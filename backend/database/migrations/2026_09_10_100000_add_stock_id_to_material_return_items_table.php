<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('material_return_items', function (Blueprint $table) {
            $table->unsignedBigInteger('stockId')
                ->nullable()
                ->after('issueItemId');

            $table->index(['returnId', 'stockId']);
        });
    }

    public function down(): void
    {
        Schema::table('material_return_items', function (Blueprint $table) {
            $table->dropIndex(['returnId', 'stockId']);
            $table->dropColumn('stockId');
        });
    }
};
