<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Run AFTER your isFromRecheck migration.
 * - pivot: PR <-> quarantine entry (mirrors requisition_requests)
 * - PR line -> quarantine item link (mirrors requestItemId)
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('requisition_rechecks', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('prId');
            $table->unsignedBigInteger('quarantineEntryId');
            $table->timestamps();

            $table->unique(['prId', 'quarantineEntryId']);
            $table->foreign('prId')->references('id')->on('purchase_requisitions')->cascadeOnDelete();
            $table->foreign('quarantineEntryId')->references('id')->on('quarantine_entries')->cascadeOnDelete();
        });

        Schema::table('purchase_requisition_items', function (Blueprint $table) {
            $table->unsignedBigInteger('quarantineItemId')->nullable()->after('requestItemId');
            $table->index('quarantineItemId');
        });
    }

    public function down(): void
    {
        Schema::table('purchase_requisition_items', function (Blueprint $table) {
            $table->dropIndex(['quarantineItemId']);
            $table->dropColumn('quarantineItemId');
        });

        Schema::dropIfExists('requisition_rechecks');
    }
};
