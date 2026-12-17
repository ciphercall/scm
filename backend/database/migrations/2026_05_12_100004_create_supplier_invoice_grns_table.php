<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Pivot between supplier_invoices and goods_receive_notes (chunk rows).
 *
 * One pivot row per (invoiceId, chunk-grnId) — multiple chunks can roll up
 * into a single invoice, but only when all of them share a single parent
 * GRN. The strict-parent rule is enforced in SupplierInvoiceService.
 *
 * Existing supplier_invoices are seeded with their current grnId so legacy
 * data still surfaces in the new merge UI.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('supplier_invoice_grns')) {
            Schema::create('supplier_invoice_grns', function (Blueprint $table) {
                $table->id();
                $table->foreignId('invoiceId')
                    ->constrained('supplier_invoices')
                    ->cascadeOnDelete();
                $table->foreignId('grnId')
                    ->constrained('goods_receive_notes')
                    ->cascadeOnDelete();
                $table->timestamps();

                $table->unique(['invoiceId', 'grnId'], 'supplier_invoice_grns_invoice_grn_unique');
                $table->index('grnId');
            });
        }

        // Seed one pivot row per legacy invoice using its scalar grnId so the
        // new merge UI shows historical invoices.
        DB::statement(
            'INSERT INTO supplier_invoice_grns ("invoiceId", "grnId", created_at, updated_at)
             SELECT si.id, si."grnId", NOW(), NOW()
             FROM supplier_invoices si
             LEFT JOIN supplier_invoice_grns sig
               ON sig."invoiceId" = si.id AND sig."grnId" = si."grnId"
             WHERE si."grnId" IS NOT NULL AND sig.id IS NULL'
        );
    }

    public function down(): void
    {
        Schema::dropIfExists('supplier_invoice_grns');
    }
};
