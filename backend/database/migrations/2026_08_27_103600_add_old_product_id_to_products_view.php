<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('DROP VIEW IF EXISTS products_view CASCADE');

        DB::statement('
        CREATE VIEW products_view AS
        SELECT
            p.id,
            p."productId",
            p."oldProductId",
            p."productName",
            p."productType",
            p.sn,
            p."qrCode",
            p."batchNo",
            p."companyId",
            c."nameEn" AS "companyName",
            p."categoryId",
            cat."name" AS "categoryName",
            p."subCategoryId",
            scat."subCategoryName" AS "subCategoryName",
            p."childCategoryId",
            ccat."childCategoryName" AS "childCategoryName",
            p."unitId",
            u."name" AS "unitName",
            p."image",
            p."basePrice",
            p."sizeOrWeight",
            p."shortName",
            p."productForm",
            p."warranty",
            p."minStock",
            p."description",
            p."crBy",
            p."appBy",
            p."status",
            p.created_at,
            p.updated_at,

            -- Identification / classification
            p."brand",
            p."variant",
            p."barcode",
            p."defaultBatchNo",
            p."abcClass",

            -- Tracking flags
            p."hasBatchTracking",
            p."hasExpiryTracking",
            p."hasSerialTracking",
            p."shelfLifeDays",

            -- Inventory planning
            p."reorderLevel",
            p."minQuantity",
            p."maxQuantity",
            p."safetyStock",
            p."leadTimeDays",

            -- Quality control
            p."qcRequired",
            p."qcParameters",
            p."qcSamplingMethod",

            -- Storage / handling
            p."storageCondition",
            p."storageTemp",
            p."handlingInstructions",

            -- Warranty
            p."warrantyMonths",
            p."warrantyPolicy",
            p."hasWarranty",

            -- Physical dimensions
            p."weight",
            p."weightUnit",
            p."length",
            p."width",
            p."height",
            p."dimensionUnit",

            -- Costing
            p."costingMethod",
            p."lastPurchasePrice",
            p."averagePurchasePrice",

            -- Product nature flags
            p."isConsumable",
            p."isAsset",
            p."isService",
            p."isRawMaterial",
            p."isScaleable",
            p."isForeign",

            -- Preferred vendor
            p."preferredVendorId",

            -- Brand (foreign key)
            p."brandId",
            br."name" AS "brandName",

            -- Legacy snake_case tracking duplicates
            p."has_batch_tracking",
            p."has_serial_tracking",

            -- Depreciation
            p."monthlyDepreciationPercent",

            -- UOM group / default UOMs
            p."uomGroupId",
            ug."name" AS "uomGroupName",
            p."defaultPurchaseUomId",
            upu."name" AS "defaultPurchaseUomName",
            p."defaultIssueUomId",
            uiu."name" AS "defaultIssueUomName",
            p."defaultTransferUomId",
            utu."name" AS "defaultTransferUomName",
            p."defaultSaleUomId",
            usu."name" AS "defaultSaleUomName",

            -- Media
            p."multiImage",

            -- Audit trail
            p."createdBy",
            p."updatedBy",
            p."submittedBy",
            p."approvedBy"
        FROM products p
        LEFT JOIN companies c ON c.id = p."companyId"
        LEFT JOIN categories cat ON cat.id = p."categoryId"
        LEFT JOIN sub_categories scat ON scat.id = p."subCategoryId"
        LEFT JOIN child_categories ccat ON ccat.id = p."childCategoryId"
        LEFT JOIN units u ON u.id = p."unitId"
        LEFT JOIN brands br ON br.id = p."brandId"
        LEFT JOIN uom_groups ug ON ug.id = p."uomGroupId"
        LEFT JOIN units upu ON upu.id = p."defaultPurchaseUomId"
        LEFT JOIN units uiu ON uiu.id = p."defaultIssueUomId"
        LEFT JOIN units utu ON utu.id = p."defaultTransferUomId"
        LEFT JOIN units usu ON usu.id = p."defaultSaleUomId"
        WHERE p.deleted_at IS NULL
    ');

        $this->rebuildDependentProductViews();
    }

    private function rebuildDependentProductViews(): void
    {
        /** @var Migration $inventoryQuarantine */
        $inventoryQuarantine = require database_path('migrations/2026_07_26_161744_create_inventory_quarantine_disposition_view.php');
        $inventoryQuarantine->up();

        /** @var Migration $procurementQcDashboard */
        $procurementQcDashboard = require database_path('migrations/2026_07_27_095525_create_procurement_and_qc_receiving_dashboard_views.php');
        $procurementQcDashboard->up();

        /** @var Migration $quotationComparison */
        $quotationComparison = require database_path('migrations/2026_08_20_101255_add_items_summary_to_procurement_quotation_comparison_view.php');
        $quotationComparison->up();
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS products_view CASCADE');

        DB::statement('
        CREATE VIEW products_view AS
        SELECT
            p.id,
            p."productId",
            p."productName",
            p."productType",
            p.sn,
            p."qrCode",
            p."batchNo",
            p."companyId",
            c."nameEn" AS "companyName",
            p."categoryId",
            cat."name" AS "categoryName",
            p."subCategoryId",
            scat."subCategoryName" AS "subCategoryName",
            p."childCategoryId",
            ccat."childCategoryName" AS "childCategoryName",
            p."unitId",
            u."name" AS "unitName",
            p."image",
            p."basePrice",
            p."sizeOrWeight",
            p."shortName",
            p."productForm",
            p."warranty",
            p."minStock",
            p."description",
            p."crBy",
            p."appBy",
            p."status",
            p.created_at,
            p.updated_at,

            -- Identification / classification
            p."brand",
            p."variant",
            p."barcode",
            p."defaultBatchNo",
            p."abcClass",

            -- Tracking flags
            p."hasBatchTracking",
            p."hasExpiryTracking",
            p."hasSerialTracking",
            p."shelfLifeDays",

            -- Inventory planning
            p."reorderLevel",
            p."minQuantity",
            p."maxQuantity",
            p."safetyStock",
            p."leadTimeDays",

            -- Quality control
            p."qcRequired",
            p."qcParameters",
            p."qcSamplingMethod",

            -- Storage / handling
            p."storageCondition",
            p."storageTemp",
            p."handlingInstructions",

            -- Warranty
            p."warrantyMonths",
            p."warrantyPolicy",
            p."hasWarranty",

            -- Physical dimensions
            p."weight",
            p."weightUnit",
            p."length",
            p."width",
            p."height",
            p."dimensionUnit",

            -- Costing
            p."costingMethod",
            p."lastPurchasePrice",
            p."averagePurchasePrice",

            -- Product nature flags
            p."isConsumable",
            p."isAsset",
            p."isService",
            p."isRawMaterial",
            p."isScaleable",
            p."isForeign",

            -- Preferred vendor
            p."preferredVendorId",

            -- Brand (foreign key)
            p."brandId",
            br."name" AS "brandName",

            -- Legacy snake_case tracking duplicates
            p."has_batch_tracking",
            p."has_serial_tracking",

            -- Depreciation
            p."monthlyDepreciationPercent",

            -- UOM group / default UOMs
            p."uomGroupId",
            ug."name" AS "uomGroupName",
            p."defaultPurchaseUomId",
            upu."name" AS "defaultPurchaseUomName",
            p."defaultIssueUomId",
            uiu."name" AS "defaultIssueUomName",
            p."defaultTransferUomId",
            utu."name" AS "defaultTransferUomName",
            p."defaultSaleUomId",
            usu."name" AS "defaultSaleUomName",

            -- Media
            p."multiImage",

            -- Audit trail
            p."createdBy",
            p."updatedBy",
            p."submittedBy",
            p."approvedBy"
        FROM products p
        LEFT JOIN companies c ON c.id = p."companyId"
        LEFT JOIN categories cat ON cat.id = p."categoryId"
        LEFT JOIN sub_categories scat ON scat.id = p."subCategoryId"
        LEFT JOIN child_categories ccat ON ccat.id = p."childCategoryId"
        LEFT JOIN units u ON u.id = p."unitId"
        LEFT JOIN brands br ON br.id = p."brandId"
        LEFT JOIN uom_groups ug ON ug.id = p."uomGroupId"
        LEFT JOIN units upu ON upu.id = p."defaultPurchaseUomId"
        LEFT JOIN units uiu ON uiu.id = p."defaultIssueUomId"
        LEFT JOIN units utu ON utu.id = p."defaultTransferUomId"
        LEFT JOIN units usu ON usu.id = p."defaultSaleUomId"
        WHERE p.deleted_at IS NULL
    ');
    }
};
