<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->string('oldProductId')->nullable()->after('productId');
            $table->index(['companyId', 'oldProductId'], 'products_company_old_product_id_index');
        });
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->dropIndex('products_company_old_product_id_index');
            $table->dropColumn('oldProductId');
        });
    }
};
