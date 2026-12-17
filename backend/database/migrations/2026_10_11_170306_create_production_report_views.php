<?php

use App\Models\WorkOrderStockMovement;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Production report views (PostgreSQL).
 *
 * Name lookups (sector, category, sub-category, unit, user, labour, stock ledger)
 * are resolved at migration time: if a lookup table or column is not found the
 * view still builds and that column is NULL. Check the "TABLES TO CONFIRM"
 * list below and adjust the candidate table names if a name column comes back empty.
 *
 * Views are read-only and never filter by feed/other; that is done in
 * ProductionReportService from config('production_reports.feed_category_ids').
 */
return new class extends Migration
{
    private const VIEWS = [
        'vw_production_register',
        'vw_production_work_orders',
        'vw_production_material_items',
        'vw_production_material_batches',
        'vw_production_yield_loss',
        'vw_production_exceptions',
    ];

    public function up(): void
    {
        foreach (self::VIEWS as $view) {
            DB::statement("DROP VIEW IF EXISTS {$view} CASCADE");
        }

        $pdo = DB::getPdo();
        $consume = $pdo->quote(WorkOrderStockMovement::REASON_CONSUME_OUTPUT);

        // ---- TABLES TO CONFIRM (first one that exists is used) ----------------
        $sectorOf   = fn (string $fk) => $this->nameOf(['sectors'], 'name', $fk);
        $categoryOf = fn (string $fk) => $this->nameOf(['categories', 'product_categories'], 'name', $fk);
        $subCatOf   = fn (string $fk) => $this->nameOf(['sub_categories', 'subcategories', 'product_sub_categories'], 'name', $fk);
        $unitOf     = fn (string $fk) => $this->nameOf(['units'], 'name', $fk);
        $userOf     = fn (string $fk) => $this->nameOf(['users'], 'name', $fk);
        $labourOf   = fn (string $fk) => $this->nameOf(['labours', 'labors', 'labour_infos'], 'name', $fk);
        $ledgerTable = $this->firstTable(['stock_ledgers', 'stock_ledger']);
        // -----------------------------------------------------------------------

        // Precomputed expressions (heredocs below stay readable)
        $poSector      = $sectorOf('po."sectorId"');
        $poDestSector  = $sectorOf('po."destinationSectorId"');
        $poCategory    = $categoryOf('p."categoryId"');
        $poUnit        = $unitOf('p."unitId"');
        $poProducedBy  = $userOf('po."producedBy"');
        $poVerifiedBy  = $userOf('po."verifiedBy"');
        $poUpdatedBy   = $userOf('po."updatedBy"');
        $poLabour      = $labourOf('po."labourId"');

        $woSector      = $sectorOf('wo."sectorId"');
        $woCategory    = $categoryOf('p."categoryId"');
        $woUnit        = $unitOf('p."unitId"');
        $woSupervisor  = $userOf('wo."supervisorId"');
        $woAssigned    = $userOf('wo."assignedTo"');
        $woUpdatedBy   = $userOf('wo."updatedBy"');

        $miMatCategory = $categoryOf('mp."categoryId"');
        $miMatSubCat   = $subCatOf('mp."subCategoryId"');
        $miMatUnit     = $unitOf('mp."unitId"');
        $miAddedBy     = $userOf('i."extraItemAddedBy"');

        // 1. Production register: one row per output (all statuses) ------------
        DB::statement(<<<SQL
CREATE VIEW vw_production_register AS
SELECT
    po."id",
    po."outputNo",
    po."outputDate",
    po."workOrderId",
    wo."workOrderNo",
    po."batchNo",
    po."lotNo",
    po."companyId",
    po."sectorId",
    {$poSector} AS "sectorName",
    po."destinationSectorId",
    {$poDestSector} AS "destinationSectorName",
    po."productId",
    p."productName",
    p."productId" AS "productCode",
    COALESCE(p."isSecretCode", false) AS "productIsSecretCode",
    p."secretCode" AS "productSecretCode",
    p."categoryId" AS "productCategoryId",
    {$poCategory} AS "productCategoryName",
    wo."productionType",
    po."goodQty",
    po."rejectQty",
    po."reworkQty",
    po."quantity" AS "totalQty",
    COALESCE(po."baseGoodQty", po."goodQty") AS "baseGoodQty",
    COALESCE(po."baseTotalQty", po."quantity") AS "baseTotalQty",
    {$poUnit} AS "uomName",
    ROUND(COALESCE(m."cost", GREATEST(po."totalCost" - COALESCE(po."labourCost", 0), 0)), 2) AS "materialCost",
    CASE WHEN m."cost" IS NULL THEN 'derived' ELSE 'movements' END AS "materialCostSource",
    COALESCE(po."labourCost", 0) AS "labourCost",
    COALESCE(po."isLabourBill", false) AS "isLabourBill",
    po."labourId",
    {$poLabour} AS "labourName",
    ROUND(CASE WHEN m."cost" IS NULL THEN 0
               ELSE GREATEST(po."totalCost" - m."cost" - COALESCE(po."labourCost", 0), 0) END, 2) AS "overheadCost",
    po."totalCost",
    po."unitCost",
    po."requiresQc",
    po."qcStatus",
    po."status",
    {$poProducedBy} AS "producedByName",
    {$poVerifiedBy} AS "verifiedByName",
    po."remarks",
    po."created_at",
    po."updated_at"
FROM production_outputs po
JOIN work_orders wo ON wo."id" = po."workOrderId"
LEFT JOIN products p ON p."id" = po."productId"
LEFT JOIN (
    SELECT "productionOutputId", SUM("qty" * COALESCE("unitCost", 0)) AS "cost"
    FROM work_order_stock_movements
    WHERE "reason" = {$consume} AND "direction" = 'out' AND "productionOutputId" IS NOT NULL
    GROUP BY "productionOutputId"
) m ON m."productionOutputId" = po."id"
WHERE po."deleted_at" IS NULL
SQL);

        // 2. Work orders: planned vs actual, scaled standard cost ---------------
        // The stored estimatedMaterialCost is the cost of one BOM batch, not the
        // whole work order, so the standard is rescaled: BOM cost / BOM output qty x planned qty.
        DB::statement(<<<SQL
CREATE VIEW vw_production_work_orders AS
SELECT
    wo."id" AS "workOrderId",
    wo."workOrderNo",
    wo."companyId",
    wo."sectorId",
    {$woSector} AS "sectorName",
    wo."destinationSectorId",
    wo."bomId",
    b."bomNo",
    b."version" AS "bomVersion",
    wo."productId",
    p."productName",
    p."productId" AS "productCode",
    COALESCE(p."isSecretCode", false) AS "productIsSecretCode",
    p."secretCode" AS "productSecretCode",
    p."categoryId" AS "productCategoryId",
    {$woCategory} AS "productCategoryName",
    wo."productionType",
    wo."plannedQty",
    wo."completedQty",
    wo."rejectedQty",
    wo."reworkedQty",
    wo."scrapQty",
    GREATEST(wo."plannedQty" - wo."completedQty" - wo."rejectedQty" - COALESCE(wo."reworkedQty", 0), 0) AS "remainingQty",
    ROUND(100 * wo."completedQty" / NULLIF(wo."plannedQty", 0), 1) AS "progressPercent",
    COALESCE(wo."uom", {$woUnit}) AS "uomName",
    wo."plannedStartDate",
    wo."plannedEndDate",
    wo."actualStartDate",
    wo."actualEndDate",
    wo."startedAt",
    wo."completedAt",
    CASE
        WHEN wo."actualEndDate" IS NOT NULL THEN GREATEST(wo."actualEndDate" - wo."plannedEndDate", 0)
        WHEN wo."status" IN ('cancelled', 'completed', 'closed') THEN 0
        ELSE GREATEST(CURRENT_DATE - wo."plannedEndDate", 0)
    END AS "delayDays",
    wo."estimatedMaterialCost" AS "storedEstimatedMaterialCost",
    ROUND(COALESCE(b."materialCost", 0) / NULLIF(b."outputQty", 0) * wo."plannedQty", 2) AS "standardMaterialCost",
    wo."estimatedLaborCost",
    wo."estimatedOverheadCost",
    wo."actualMaterialCost",
    wo."actualLaborCost",
    wo."actualOverheadCost",
    wo."totalActualCost",
    ROUND(COALESCE(b."materialCost", 0) / NULLIF(b."outputQty", 0) * wo."plannedQty"
          + COALESCE(wo."estimatedLaborCost", 0) + COALESCE(wo."estimatedOverheadCost", 0), 2) AS "standardTotalCost",
    wo."actualMaterialCost"
        - ROUND(COALESCE(b."materialCost", 0) / NULLIF(b."outputQty", 0) * wo."plannedQty", 2) AS "materialVariance",
    COALESCE(wo."actualLaborCost", 0) - COALESCE(wo."estimatedLaborCost", 0) AS "laborVariance",
    COALESCE(wo."actualOverheadCost", 0) - COALESCE(wo."estimatedOverheadCost", 0) AS "overheadVariance",
    wo."status",
    {$woSupervisor} AS "supervisorName",
    {$woAssigned} AS "assignedToName",
    wo."remarks",
    wo."created_at",
    wo."updated_at"
FROM work_orders wo
LEFT JOIN boms b ON b."id" = wo."bomId"
LEFT JOIN products p ON p."id" = wo."productId"
WHERE wo."deleted_at" IS NULL
SQL);

        // 3. Material items: one row per work order item ------------------------
        DB::statement(<<<SQL
CREATE VIEW vw_production_material_items AS
SELECT
    i."id" AS "itemId",
    wo."id" AS "workOrderId",
    wo."workOrderNo",
    wo."status" AS "workOrderStatus",
    wo."companyId",
    wo."sectorId",
    {$woSector} AS "sectorName",
    wo."plannedStartDate" AS "workOrderDate",
    wo."actualMaterialCost" AS "workOrderActualMaterialCost",
    wo."productId",
    fp."productName",
    COALESCE(fp."isSecretCode", false) AS "productIsSecretCode",
    fp."secretCode" AS "productSecretCode",
    fp."categoryId" AS "productCategoryId",
    i."productId" AS "materialId",
    mp."productName" AS "materialName",
    mp."productId" AS "materialCode",
    COALESCE(mp."isSecretCode", false) AS "materialIsSecretCode",
    mp."secretCode" AS "materialSecretCode",
    mp."categoryId" AS "materialCategoryId",
    {$miMatCategory} AS "materialCategoryName",
    mp."subCategoryId" AS "materialSubCategoryId",
    {$miMatSubCat} AS "materialSubCategoryName",
    {$miMatUnit} AS "uomName",
    COALESCE(i."isExtraItem", false) AS "isExtraItem",
    i."extraItemReason",
    {$miAddedBy} AS "extraItemAddedByName",
    i."created_at" AS "addedOn",
    i."requiredQty",
    i."issuedQty",
    i."consumedQty",
    i."returnedQty",
    COALESCE(i."scrapQty", 0) AS "scrapQty",
    i."issuedQty" - i."consumedQty" - i."returnedQty" AS "balanceQty",
    i."consumedQty" - i."requiredQty" AS "varianceQty",
    ROUND(100 * (i."consumedQty" - i."requiredQty") / NULLIF(i."requiredQty", 0), 2) AS "variancePercent",
    COALESCE(i."unitCost", 0) AS "unitCost",
    ROUND(i."requiredQty" * COALESCE(i."unitCost", 0), 2) AS "requiredCost",
    ROUND(i."issuedQty" * COALESCE(i."unitCost", 0), 2) AS "issuedCost",
    ROUND(i."consumedQty" * COALESCE(i."unitCost", 0), 2) AS "consumedCost",
    ROUND(i."returnedQty" * COALESCE(i."unitCost", 0), 2) AS "returnedCost",
    ROUND((i."consumedQty" - i."requiredQty") * COALESCE(i."unitCost", 0), 2) AS "varianceCost",
    CASE
        WHEN i."requiredQty" = 0 AND i."returnedQty" > 0 THEN 'Returned unused'
        WHEN i."consumedQty" > 0 AND i."consumedQty" >= i."requiredQty" THEN 'Consumed'
        WHEN i."consumedQty" > 0 THEN 'Partly consumed'
        WHEN i."issuedQty" > 0 THEN 'Issued'
        ELSE 'Pending'
    END AS "itemStatusLabel"
FROM work_order_items i
JOIN work_orders wo ON wo."id" = i."workOrderId" AND wo."deleted_at" IS NULL
LEFT JOIN products mp ON mp."id" = i."productId"
LEFT JOIN products fp ON fp."id" = wo."productId"
SQL);

        // 4. Material batches (FIFO layers consumed by each output) --------------
        $ledgerJoin = $ledgerTable ? "LEFT JOIN \"{$ledgerTable}\" sl ON sl.\"id\" = src.\"stockLedgerId\"" : '';
        $batchExpr  = ($ledgerTable && Schema::hasColumn($ledgerTable, 'batchNo')) ? 'sl."batchNo"' : 'NULL::text';
        $mbSector   = $sectorOf('po."sectorId"');
        $mbCatName  = $categoryOf('mp."categoryId"');

        DB::statement(<<<SQL
CREATE VIEW vw_production_material_batches AS
SELECT
    m."id" AS "movementId",
    po."id" AS "outputId",
    po."outputNo",
    po."outputDate",
    po."status" AS "outputStatus",
    po."companyId",
    po."sectorId",
    {$mbSector} AS "sectorName",
    wo."workOrderNo",
    po."productId",
    fp."productName",
    COALESCE(fp."isSecretCode", false) AS "productIsSecretCode",
    fp."secretCode" AS "productSecretCode",
    fp."categoryId" AS "productCategoryId",
    m."productId" AS "materialId",
    mp."productName" AS "materialName",
    COALESCE(mp."isSecretCode", false) AS "materialIsSecretCode",
    mp."secretCode" AS "materialSecretCode",
    mp."categoryId" AS "materialCategoryId",
    {$mbCatName} AS "materialCategoryName",
    {$batchExpr} AS "sourceBatchNo",
    m."qty",
    COALESCE(m."unitCost", 0) AS "unitCost",
    ROUND(m."qty" * COALESCE(m."unitCost", 0), 2) AS "cost"
FROM work_order_stock_movements m
JOIN production_outputs po ON po."id" = m."productionOutputId" AND po."deleted_at" IS NULL
JOIN work_orders wo ON wo."id" = m."workOrderId"
LEFT JOIN products mp ON mp."id" = m."productId"
LEFT JOIN products fp ON fp."id" = po."productId"
LEFT JOIN work_order_stock_movements src ON src."id" = m."sourceMovementId"
{$ledgerJoin}
WHERE m."reason" = {$consume} AND m."direction" = 'out'
SQL);

        // 5. Yield and loss: one row per work order ------------------------------
        $wastage = Schema::hasTable('production_wastages')
            ? 'SELECT "workOrderId", SUM("quantity") AS "qty", SUM(COALESCE("estimatedValue", 0)) AS "val" FROM production_wastages GROUP BY "workOrderId"'
            : 'SELECT NULL::bigint AS "workOrderId", 0::numeric AS "qty", 0::numeric AS "val" WHERE false';
        $byprod = Schema::hasTable('production_byproducts')
            ? 'SELECT "workOrderId", SUM("quantity") AS "qty", SUM(COALESCE("estimatedValue", 0)) AS "val" FROM production_byproducts GROUP BY "workOrderId"'
            : 'SELECT NULL::bigint AS "workOrderId", 0::numeric AS "qty", 0::numeric AS "val" WHERE false';

        DB::statement(<<<SQL
CREATE VIEW vw_production_yield_loss AS
SELECT
    wo."id" AS "workOrderId",
    wo."workOrderNo",
    wo."companyId",
    wo."sectorId",
    {$woSector} AS "sectorName",
    wo."plannedStartDate" AS "workOrderDate",
    wo."productId",
    p."productName",
    COALESCE(p."isSecretCode", false) AS "productIsSecretCode",
    p."secretCode" AS "productSecretCode",
    p."categoryId" AS "productCategoryId",
    COALESCE(wo."uom", {$woUnit}) AS "uomName",
    wo."status",
    wo."completedQty",
    wo."rejectedQty",
    COALESCE(wo."reworkedQty", 0) AS "reworkedQty",
    ROUND(100 * wo."completedQty" / NULLIF(wo."completedQty" + wo."rejectedQty" + COALESCE(wo."reworkedQty", 0), 0), 2) AS "yieldPercent",
    ROUND(100 * wo."rejectedQty" / NULLIF(wo."completedQty" + wo."rejectedQty" + COALESCE(wo."reworkedQty", 0), 0), 2) AS "rejectPercent",
    COALESCE(w."qty", 0) AS "wastageQty",
    COALESCE(w."val", 0) AS "wastageValue",
    COALESCE(bp."qty", 0) AS "byproductQty",
    COALESCE(bp."val", 0) AS "byproductValue",
    COALESCE(wo."scrapQty", 0) AS "scrapQty"
FROM work_orders wo
LEFT JOIN products p ON p."id" = wo."productId"
LEFT JOIN ({$wastage}) w ON w."workOrderId" = wo."id"
LEFT JOIN ({$byprod}) bp ON bp."workOrderId" = wo."id"
WHERE wo."deleted_at" IS NULL
SQL);

        // 6. Cancelled / rejected / reversed -------------------------------------
        // Reason text is read back from remarks ("Cancellation reason: ..." / "Reversal reason: ...")
        // until dedicated cancel/reverse columns exist.
        $excSector = $sectorOf('po."sectorId"');
        $excWoSector = $sectorOf('wo."sectorId"');

        $outputSelect = function (string $type, string $where, string $reasonExpr, string $qtyExpr, string $costExpr) use ($excSector, $poUnit, $poUpdatedBy): string {
            return <<<SQL
SELECT
    '{$type}'::text AS "exceptionType",
    po."outputNo"::text AS "documentNo",
    po."outputDate"::date AS "documentDate",
    wo."workOrderNo"::text AS "workOrderNo",
    po."companyId",
    po."sectorId",
    {$excSector}::text AS "sectorName",
    po."productId",
    p."productName"::text AS "productName",
    p."productId"::text AS "productCode",
    COALESCE(p."isSecretCode", false) AS "productIsSecretCode",
    p."secretCode"::text AS "productSecretCode",
    p."categoryId" AS "productCategoryId",
    ({$qtyExpr})::numeric AS "quantity",
    {$poUnit}::text AS "uomName",
    ({$costExpr})::numeric AS "costImpact",
    ({$reasonExpr})::text AS "reason",
    {$poUpdatedBy}::text AS "actionByName",
    po."updated_at"::timestamp AS "actionAt",
    po."status"::text AS "status"
FROM production_outputs po
JOIN work_orders wo ON wo."id" = po."workOrderId"
LEFT JOIN products p ON p."id" = po."productId"
WHERE po."deleted_at" IS NULL AND {$where}
SQL;
        };

        $cancelledOutputs = $outputSelect(
            'Cancelled output',
            'po."status" = \'cancelled\'',
            'NULLIF(TRIM(SUBSTRING(po."remarks" FROM \'Cancellation reason: (.*)$\')), \'\')',
            'po."quantity"',
            'COALESCE(po."totalCost", 0)'
        );
        $reversedOutputs = $outputSelect(
            'Reversed output',
            'po."status" = \'reversed\'',
            'NULLIF(TRIM(SUBSTRING(po."remarks" FROM \'Reversal reason: (.*)$\')), \'\')',
            'po."goodQty"',
            'COALESCE(po."totalCost", 0)'
        );
        $rejectedQty = $outputSelect(
            'Rejected quantity',
            'po."status" = \'posted\' AND po."rejectQty" > 0',
            'NULL',
            'po."rejectQty"',
            'po."rejectQty" * COALESCE(po."unitCost", 0)'
        );

        $woUnitX = $woUnit;
        $cancelledWos = <<<SQL
SELECT
    'Cancelled work order'::text AS "exceptionType",
    wo."workOrderNo"::text AS "documentNo",
    wo."plannedStartDate"::date AS "documentDate",
    wo."workOrderNo"::text AS "workOrderNo",
    wo."companyId",
    wo."sectorId",
    {$excWoSector}::text AS "sectorName",
    wo."productId",
    p."productName"::text AS "productName",
    p."productId"::text AS "productCode",
    COALESCE(p."isSecretCode", false) AS "productIsSecretCode",
    p."secretCode"::text AS "productSecretCode",
    p."categoryId" AS "productCategoryId",
    wo."plannedQty"::numeric AS "quantity",
    COALESCE(wo."uom", {$woUnitX})::text AS "uomName",
    COALESCE(wo."actualMaterialCost", 0)::numeric AS "costImpact",
    wo."remarks"::text AS "reason",
    {$woUpdatedBy}::text AS "actionByName",
    wo."updated_at"::timestamp AS "actionAt",
    wo."status"::text AS "status"
FROM work_orders wo
LEFT JOIN products p ON p."id" = wo."productId"
WHERE wo."deleted_at" IS NULL AND wo."status" = 'cancelled'
SQL;

        DB::statement(
            "CREATE VIEW vw_production_exceptions AS\n"
            . $cancelledOutputs . "\nUNION ALL\n"
            . $reversedOutputs . "\nUNION ALL\n"
            . $cancelledWos . "\nUNION ALL\n"
            . $rejectedQty
        );
    }

    public function down(): void
    {
        foreach (self::VIEWS as $view) {
            DB::statement("DROP VIEW IF EXISTS {$view} CASCADE");
        }
    }

    private function firstTable(array $candidates): ?string
    {
        foreach ($candidates as $table) {
            if (Schema::hasTable($table)) {
                return $table;
            }
        }

        return null;
    }

    /** Correlated sub-select returning one name column, or NULL when the table/column is missing. */
    private function nameOf(array $tables, string $column, string $fk): string
    {
        $table = $this->firstTable($tables);

        if (! $table || ! Schema::hasColumn($table, $column)) {
            return 'NULL::text';
        }

        return "(SELECT x.\"{$column}\" FROM \"{$table}\" x WHERE x.\"id\" = {$fk} LIMIT 1)";
    }
};
