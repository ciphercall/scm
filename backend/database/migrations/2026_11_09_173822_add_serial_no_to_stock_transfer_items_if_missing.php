<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void {
        if (!Schema::hasColumn('stock_transfer_items', 'serialNo')) {
            Schema::table('stock_transfer_items', function (Blueprint $table) {
                $table->text('serialNo')->nullable();
            });
        }
    }
    public function down(): void {
        // Intentionally do not drop user data on rollback.
    }
};
