<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('material_issues', function (Blueprint $table) {
            $table->jsonb('quarantineEntryIds')
                ->nullable()
                ->after('id');
        });

        Schema::table('material_issue_items', function (Blueprint $table) {
            $table->unsignedBigInteger('quarantineItemId')
                ->nullable()
                ->after('id');
        });
    }

    public function down(): void
    {
        Schema::table('material_issues', function (Blueprint $table) {
            $table->dropColumn('quarantineEntryIds');
        });

        Schema::table('material_issue_items', function (Blueprint $table) {
            $table->dropColumn('quarantineItemId');
        });
    }
};