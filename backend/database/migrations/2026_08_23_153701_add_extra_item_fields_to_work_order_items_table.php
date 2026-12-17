<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('work_order_items', function (Blueprint $table) {
            $table->boolean('isExtraItem')->default(false)->after('status');
            $table->text('extraItemReason')->nullable()->after('isExtraItem');
        });
    }

    public function down(): void
    {
        Schema::table('work_order_items', function (Blueprint $table) {
            $table->dropColumn(['isExtraItem', 'extraItemReason']);
        });
    }
};
