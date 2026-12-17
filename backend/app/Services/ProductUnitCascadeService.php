<?php

namespace App\Services;

use App\Models\Product;
use Illuminate\Support\Facades\DB;

/**
 * When a product's base unit (Product::unitId) changes, every table that
 * stores a per-line unit for that product is relabelled from the old unit
 * to the new one (1:1 — quantities are left untouched, only the unit
 * reference/label is swapped). This runs against every row for the
 * product, including closed/historical records.
 *
 * Two kinds of columns are handled:
 *  - FK columns (unitId/uomId): only rows currently on the old unit are
 *    moved to the new one.
 *  - Free-typed text columns (uom/unit, no FK): forced to the new unit's
 *    name for every row belonging to this product, regardless of current
 *    value — these tables have no reliable way to detect "was this row on
 *    the old unit" since the text isn't a validated reference.
 *
 * NOTE: this is a relabel, not a conversion. It assumes the old and new
 * units represent the same physical quantity (e.g. correcting a
 * mis-assigned unit). If the new unit is not truly equivalent, historical
 * quantities will be mislabelled — this is intentional per product
 * decision, not an oversight.
 */
class ProductUnitCascadeService
{
    /**
     * Tables keyed by their per-line unit column name. Views
     * (products_view, view_scm_*) are intentionally excluded — they're
     * derived from these base tables and update automatically.
     * uom_group_units is also excluded — it defines UOM groups, it is
     * not a product-usage record.
     */
    private const UNIT_ID_TABLES = [
        'inventories',
        'ledgers',
        'stock_adjustments',
    ];

    private const UOM_ID_TABLES = [
        'count_adjustment_items',
        'cycle_counts',
        'grn_items',
        'material_issue_items',
        'material_return_items',
        'product_request_items',
        'production_outputs',
        'production_plan_items',
        'purchase_order_items',
        'purchase_requisition_items',
        'qc_failed_items',
        'qc_inspections',
        'quarantine_items',
        'repair_order_items',
        'rfq_items',
        'scrap_sale_items',
        'stock_custody_assignments',
        'stock_ledgers',
        'stock_receive_details',
        'stock_transfer_items',
        'stocks',
        'supplier_invoice_items',
        'vendor_quotation_items',
        'vendor_return_items',
        'work_order_items',
    ];

    /**
     * Tables with only a free-typed text unit column (no FK) — table =>
     * column name. These are force-overwritten to the new unit's name for
     * every row belonging to this product, regardless of what the
     * existing text says (pre-existing typos/blanks/mismatches included),
     * since the row unambiguously belongs to a product whose unit changed.
     *
     * qc_inspection_details and qc_standard_details are intentionally
     * excluded — they have no productId column, so there is no direct way
     * to tie a row to this product.
     */
    private const TEXT_UNIT_TABLES = [
        'bom_items' => 'uom',
        'disposal_items' => 'uom',
        'production_byproducts' => 'uom',
        'production_wastages' => 'uom',
        'putaway_items' => 'uom',
        'qc_parameters' => 'unit',
        'wastage_items' => 'uom',
        'work_orders' => 'uom',
    ];

    /**
     * Relabel every recorded unit reference for this product from
     * $oldUnitId to $newUnitId. No-ops (returns []) if the unit didn't
     * actually change.
     *
     * @return array<string, int> table name => rows updated
     */
    public function cascade(Product $product, ?int $oldUnitId, ?int $newUnitId): array
    {
        if ($oldUnitId === null || $newUnitId === null || $oldUnitId === $newUnitId) {
            return [];
        }

        $productId = (int) $product->id;
        $newUnitName = DB::table('units')->where('id', $newUnitId)->value('name');
        $results = [];

        DB::transaction(function () use ($productId, $oldUnitId, $newUnitId, $newUnitName, &$results) {
            foreach (self::UNIT_ID_TABLES as $table) {
                $results[$table] = $this->relabel($table, 'unitId', $productId, $oldUnitId, $newUnitId);
            }

            foreach (self::UOM_ID_TABLES as $table) {
                $results[$table] = $this->relabel($table, 'uomId', $productId, $oldUnitId, $newUnitId);
            }

            // product_allowed_uoms is config, not a usage record, but it
            // still references the old base unit and needs to move with it.
            $results['product_allowed_uoms'] = $this->relabel(
                'product_allowed_uoms',
                'unitId',
                $productId,
                $oldUnitId,
                $newUnitId
            );

            if ($newUnitName !== null) {
                foreach (self::TEXT_UNIT_TABLES as $table => $column) {
                    $results[$table] = $this->relabelText($table, $column, $productId, $newUnitName);
                }
            }
        });

        return $results;
    }

    private function relabel(string $table, string $column, int $productId, int $oldUnitId, int $newUnitId): int
    {
        return DB::table($table)
            ->where('productId', $productId)
            ->where($column, $oldUnitId)
            ->update([$column => $newUnitId]);
    }

    /**
     * Force every row for this product to the new unit's display name,
     * regardless of what text is currently stored — see TEXT_UNIT_TABLES
     * doc comment for why this is unconditional rather than matched
     * against the old unit's name.
     */
    private function relabelText(string $table, string $column, int $productId, string $newUnitName): int
    {
        return DB::table($table)
            ->where('productId', $productId)
            ->update([$column => $newUnitName]);
    }
}
