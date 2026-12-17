<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;


return new class extends Migration
{
    public function up(): void
    {
        Schema::table('work_order_items', function (Blueprint $table) {
            $table->unsignedBigInteger('extraItemAddedBy')->nullable()->after('extraItemReason');
            $table->index('extraItemAddedBy');
        });
    }

    public function down(): void
    {
        Schema::table('work_order_items', function (Blueprint $table) {
            $table->dropIndex(['extraItemAddedBy']);
            $table->dropColumn('extraItemAddedBy');
        });
    }
};