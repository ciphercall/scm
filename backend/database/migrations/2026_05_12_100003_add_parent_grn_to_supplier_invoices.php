<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Add parentGrnId to supplier_invoices.
 *
 * Strict invoice→parent rule: a supplier invoice can roll up many chunk
 * GRNs but only ones that share a single parent. Existing rows are back-
 * filled so legacy invoices keep working.
 *
 * The scalar grnId column is retained for back-compat; it now mirrors
 * parentGrnId (the parent of the chunk GRNs whose items the invoice merged).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('supplier_invoices', function (Blueprint $table) {
            if (!Schema::hasColumn('supplier_invoices', 'parentGrnId')) {
                $table->foreignId('parentGrnId')
                    ->nullable()
                    ->after('grnId')
                    ->constrained('goods_receive_notes');
            }
        });

        // Back-fill: every existing invoice had a 1:1 link via grnId; point
        // parentGrnId at the same row so legacy queries (and the new merge
        // UI) still see them.
        DB::statement(
            'UPDATE supplier_invoices
             SET "parentGrnId" = "grnId"
             WHERE "grnId" IS NOT NULL
               AND "parentGrnId" IS NULL'
        );
    }

    public function down(): void
    {
        Schema::table('supplier_invoices', function (Blueprint $table) {
            if (Schema::hasColumn('supplier_invoices', 'parentGrnId')) {
                $table->dropConstrainedForeignId('parentGrnId');
            }
        });
    }
};
