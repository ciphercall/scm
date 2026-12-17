<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('purchase_orders', 'purchaseType')) {
            Schema::table('purchase_orders', function (Blueprint $table) {
                $table->enum('purchaseType', [
                    'local',
                    'international',
                    'fixed_dealer',
                    'project',
                ])->default('local')->after('poNo');
            });
        }

        if (! Schema::hasColumn('purchase_orders', 'isMultiDelivery')) {
            Schema::table('purchase_orders', function (Blueprint $table) {
                $table->boolean('isMultiDelivery')->default(false)->after('partialDeliveryAllowed');
            });
        }

        if (! Schema::hasColumn('purchase_orders', 'deliveryExpense')) {
            Schema::table('purchase_orders', function (Blueprint $table) {
                $table->decimal('deliveryExpense', 15, 2)->default(0)->after('freightCharges');
            });
        }

        if (! Schema::hasColumn('purchase_orders', 'additionalExpense')) {
            Schema::table('purchase_orders', function (Blueprint $table) {
                $table->decimal('additionalExpense', 15, 2)->default(0)->after('otherCharges');
            });
        }

        if (! Schema::hasColumn('purchase_orders', 'additionalExpenseReason')) {
            Schema::table('purchase_orders', function (Blueprint $table) {
                $table->string('additionalExpenseReason')->nullable()->after('additionalExpense');
            });
        }
    }

    public function down(): void
    {
        Schema::table('purchase_orders', function (Blueprint $table) {
            $table->dropColumn([
                'purchaseType',
                'isMultiDelivery',
                'deliveryExpense',
                'additionalExpense',
                'additionalExpenseReason'
            ]);
        });
    }
};