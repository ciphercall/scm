<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('purchase_order_items', function (Blueprint $table) {
            $table->string('packagingType')->nullable()->after('warrantyTerms');
            $table->boolean('withPackaging')->default(false)->after('packagingType');
        });
    }

    public function down(): void
    {
        Schema::table('purchase_order_items', function (Blueprint $table) {
            if (Schema::hasColumn('purchase_order_items', 'packagingType')) {
                $table->dropColumn('packagingType');
            }
            if (Schema::hasColumn('purchase_order_items', 'withPackaging')) {
                $table->dropColumn('withPackaging');
            }
        });
    }
};
