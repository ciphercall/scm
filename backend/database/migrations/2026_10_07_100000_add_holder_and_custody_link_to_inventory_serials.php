<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * inventory_serials never had holder columns even though several services
     * (InventorySerialService, InventorySerialIssueService, ...) already read
     * and write holderType/holderId — those writes were silently discarded.
     * The custody link records which stock_custody_assignments line a serial
     * was assigned to from the serial-assignment screen.
     */
    public function up(): void
    {
        Schema::table('inventory_serials', function (Blueprint $table) {
            $table->string('holderType', 30)->nullable()->after('stockId');
            $table->unsignedBigInteger('holderId')->nullable()->after('holderType');
            $table->unsignedBigInteger('custodyAssignmentId')->nullable()->after('holderId');

            $table->index(['holderType', 'holderId'], 'idx_inventory_serial_holder');
            $table->index('custodyAssignmentId', 'idx_inventory_serial_custody');
        });

        Schema::table('inventory_serials_transactions', function (Blueprint $table) {
            $table->string('fromHolderType', 30)->nullable()->after('fromStockId');
            $table->unsignedBigInteger('fromHolderId')->nullable()->after('fromHolderType');
            $table->string('toHolderType', 30)->nullable()->after('fromHolderId');
            $table->unsignedBigInteger('toHolderId')->nullable()->after('toHolderType');

            $table->index(['toHolderType', 'toHolderId'], 'idx_serial_transaction_to_holder');
        });
    }

    public function down(): void
    {
        Schema::table('inventory_serials_transactions', function (Blueprint $table) {
            $table->dropIndex('idx_serial_transaction_to_holder');
            $table->dropColumn(['fromHolderType', 'fromHolderId', 'toHolderType', 'toHolderId']);
        });

        Schema::table('inventory_serials', function (Blueprint $table) {
            $table->dropIndex('idx_inventory_serial_holder');
            $table->dropIndex('idx_inventory_serial_custody');
            $table->dropColumn(['holderType', 'holderId', 'custodyAssignmentId']);
        });
    }
};
