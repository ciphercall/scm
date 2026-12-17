<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('vendor_quotation_items', function (Blueprint $table) {
            $table->decimal('awardedQty', 15, 4)->nullable()->after('isAwarded');
        });
    }

    public function down(): void
    {
        Schema::table('vendor_quotation_items', function (Blueprint $table) {
            $table->dropColumn('awardedQty');
        });
    }
};
