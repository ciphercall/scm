<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Reconcile the migrations table after 13 duplicate-named migration files were
 * renamed to unique, descriptive names (March 29 2026).
 *
 * On a database that already carried the old names this migration updates them
 * to match the renamed files on disk. On a fresh install the rows already carry
 * the new names, so the UPDATEs simply match zero rows and the migration is a
 * harmless no-op.
 */
return new class extends Migration
{
    private array $renames = [
        '2024_11_19_160844_add_column_to_bank_lists_table'                   => '2024_11_19_160844_add_company_id_to_bank_lists_table',
        '2024_11_20_180649_add_column_to_bank_lists_table'                   => '2024_11_20_180649_add_short_name_to_bank_lists_table',
        '2024_12_07_135129_add_column_to_bank_lists_table'                   => '2024_12_07_135129_add_is_cash_to_bank_lists_table',
        '2024_12_17_134845_add_multiple_column_to_account_ledger_name_table' => '2024_12_17_134845_add_party_columns_to_account_ledger_name_table',
        '2025_09_07_124328_add_multiple_column_to_account_ledger_name_table' => '2025_09_07_124328_add_balance_columns_to_account_ledger_name_table',
        '2025_01_26_094857_add_column_to_products_table'                     => '2025_01_26_094857_add_size_or_weight_to_products_table',
        '2025_02_23_140655_add_column_to_products_table'                     => '2025_02_23_140655_add_short_name_to_products_table',
        '2025_02_25_161450_add_multiple_column_to_sectors_table'             => '2025_02_25_161450_add_depot_cost_columns_to_sectors_table',
        '2025_06_18_152903_add_multiple_column_to_sectors_table'             => '2025_06_18_152903_add_sector_type_and_incharge_to_sectors_table',
        '2025_10_05_122300_add_column_to_dealers_table'                      => '2025_10_05_122300_add_chicks_opening_balance_to_dealers_table',
        '2025_10_16_100706_add_column_to_dealers_table'                      => '2025_10_16_100706_add_alter_phone_to_dealers_table',
        '2026_03_16_104114_create_invoice_payment_priorities_table'           => '2026_03_16_104114_create_invoice_payment_priorities_initial_table',
        '2026_03_16_110053_create_qc_standard_details_table'                 => '2026_03_16_110053_create_qc_standards_table',
    ];

    public function up(): void
    {
        foreach ($this->renames as $old => $new) {
            DB::table('migrations')
                ->where('migration', $old)
                ->update(['migration' => $new]);
        }
    }

    public function down(): void
    {
        foreach ($this->renames as $old => $new) {
            DB::table('migrations')
                ->where('migration', $new)
                ->update(['migration' => $old]);
        }
    }
};
