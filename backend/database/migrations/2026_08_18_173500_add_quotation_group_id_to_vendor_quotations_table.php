<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('vendor_quotations', function (Blueprint $table) {
            $table->uuid('quotationGroupId')->nullable()->after('captureSource');
            $table->index('quotationGroupId');
        });
    }

    public function down(): void
    {
        Schema::table('vendor_quotations', function (Blueprint $table) {
            $table->dropIndex(['quotationGroupId']);
            $table->dropColumn('quotationGroupId');
        });
    }
};
