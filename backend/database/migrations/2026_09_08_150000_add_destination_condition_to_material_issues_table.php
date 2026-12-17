<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('material_issues', 'destinationCondition')) {
            Schema::table('material_issues', function (Blueprint $table) {
                $table->string('destinationCondition', 10)
                    ->nullable()
                    ->default('good')
                    ->comment('Sector-issue restock condition: good or used');
            });
        }
    }

    public function down(): void
    {
        Schema::table('material_issues', function (Blueprint $table) {
            $table->dropColumn('destinationCondition');
        });
    }
};
