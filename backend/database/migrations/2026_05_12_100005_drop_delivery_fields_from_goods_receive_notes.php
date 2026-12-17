<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Drop delivery columns from goods_receive_notes.
 *
 * In the QC-first runtime delivery context lives on po_delivery_schedules.
 * The GRN itself only needs receipt accounting (totals, status, audit fields),
 * so the six "delivery" columns are removed. `attachments` and `note` remain
 * because they are still useful as general GRN notes (not delivery data).
 *
 * The down() path recreates the columns as nullable so a roll-back doesn't
 * lose schema shape — historical values are not preserved by the rollback.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('goods_receive_notes', function (Blueprint $table) {
            foreach (['deliveryDate', 'deliveryNoteNo', 'vehicleNo', 'driverName', 'driverPhone', 'receivingRemarks'] as $column) {
                if (Schema::hasColumn('goods_receive_notes', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }

    public function down(): void
    {
        Schema::table('goods_receive_notes', function (Blueprint $table) {
            if (!Schema::hasColumn('goods_receive_notes', 'deliveryDate')) {
                $table->date('deliveryDate')->nullable()->after('grnDate');
            }
            if (!Schema::hasColumn('goods_receive_notes', 'deliveryNoteNo')) {
                $table->string('deliveryNoteNo')->nullable()->after('deliveryDate');
            }
            if (!Schema::hasColumn('goods_receive_notes', 'vehicleNo')) {
                $table->string('vehicleNo')->nullable()->after('deliveryNoteNo');
            }
            if (!Schema::hasColumn('goods_receive_notes', 'driverName')) {
                $table->string('driverName')->nullable()->after('vehicleNo');
            }
            if (!Schema::hasColumn('goods_receive_notes', 'driverPhone')) {
                $table->string('driverPhone')->nullable()->after('driverName');
            }
            if (!Schema::hasColumn('goods_receive_notes', 'receivingRemarks')) {
                $table->text('receivingRemarks')->nullable()->after('driverPhone');
            }
        });
    }
};
