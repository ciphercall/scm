<?php
namespace App\Services\Reports;

final class InventoryMovementClassifier
{
    // Exact types plus document suffixes: do not treat all transfer_out as transfer or all receive as purchase.
    public static function sql(): string
    {
        return <<<'SQL'
CASE
 WHEN l."documentType" LIKE '%MaterialIssue' AND l."transactionType" = 'issue' AND l."outQty" > 0 THEN 'issue'
 WHEN l."documentType" LIKE '%MaterialIssue' AND l."transactionType" = 'issue_reversal_in' AND l."inQty" > 0 THEN 'issue_reversal'
 WHEN l."documentType" LIKE '%MaterialReturn' AND l."transactionType" IN ('return_in','quarantine_in','material_return') AND l."inQty" > 0 THEN 'material_return'
WHEN l."transactionType" = 'issue_used_in' THEN 'used_stock_in'
WHEN l."transactionType" IN ('issue_reversal_out','custody_out') THEN 'custody_movement' WHEN l."documentType" LIKE '%StockTransfer' AND l."transactionType" = 'transfer_out' THEN 'transfer_out'
 WHEN l."documentType" LIKE '%StockReceive' AND l."transactionType" IN ('transfer_in','transfer_return_in') THEN l."transactionType"::text
 WHEN l."transactionType" = 'vendor_return_replacement_in' THEN 'vendor_replacement'
 WHEN l."documentType" LIKE '%VendorReturn' AND l."transactionType" = 'return_out' THEN 'vendor_return'
 WHEN l."documentType" LIKE '%QuarantineEntry' OR l."transactionType" ~ '^(quarantine|recheck|component_recovery)' THEN 'quarantine_movement'
 WHEN l."transactionType" ~ '^repair' THEN 'repair_movement'
WHEN l."transactionType" IN ('scrap_out','wastage_out','disposal_out','wastage') AND l."outQty" > 0 THEN 'loss_candidate'
 WHEN l."transactionType" = 'purchase' AND l."inQty" > 0 THEN 'purchase_receipt'
 WHEN l."transactionType" = 'receive' AND l."inQty" > 0 AND l."documentType" LIKE '%GoodsReceiveNote' THEN 'purchase_receipt'
 WHEN l."transactionType" = 'production_in' THEN 'production_in'
 WHEN l."transactionType" = 'production_out' THEN 'production_out_candidate'
 WHEN l."transactionType" ~ '^adjustment' THEN 'adjustment'
 WHEN l."transactionType" = 'qc_failed_in' THEN 'qc_failed'
 WHEN l."documentType" LIKE '%WorkOrder' AND l."transactionType" = 'issue' AND l."outQty" > 0 THEN 'production_issue'
WHEN l."transactionType" = 'grn_adjust_in' AND l."inQty" > 0 THEN 'purchase_receipt'

 ELSE 'unmapped'
END
SQL;
    }

    public static function displaySql(): string
    {
        return <<<'SQL'
    CASE
    WHEN "movementClass" = 'custody_movement' AND "transactionType" = 'issue_reversal_out' THEN 'issue_reversal'
    WHEN "movementClass" = 'custody_movement' AND "documentType" LIKE '%MaterialIssue' THEN 'issue'
    WHEN "movementClass" = 'custody_movement' AND "documentType" LIKE '%MaterialReturn' THEN 'material_return'
    WHEN "movementClass" = 'issue_used_in' THEN 'issue'
    ELSE "movementClass"
    END
    SQL;
    }
}
