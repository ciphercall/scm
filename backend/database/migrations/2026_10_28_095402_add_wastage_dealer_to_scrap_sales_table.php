<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('scrap_sales', function (Blueprint $table) {
            // Wastage dealers live in the transport system, so no FK: id/code + name snapshot only.
            $table->unsignedBigInteger('wastageDealerId')->nullable()->index()->after('buyerContact');
            $table->string('wastageDealerCode', 100)->nullable()->after('wastageDealerId');
        });
    }

    public function down(): void
    {
        Schema::table('scrap_sales', function (Blueprint $table) {
            $table->dropIndex(['wastageDealerId']);
            $table->dropColumn(['wastageDealerId', 'wastageDealerCode']);
        });
    }
};
