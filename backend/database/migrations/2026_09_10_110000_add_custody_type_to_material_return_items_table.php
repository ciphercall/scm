<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('material_return_items', function (Blueprint $table) {
            $table->string('custodyType', 30)
                ->nullable()
                ->after('stockId');

            $table->unsignedBigInteger('custodyHolderId')
                ->nullable()
                ->after('custodyType');

            $table->index(['stockId', 'custodyType']);
        });
    }

    public function down(): void
    {
        Schema::table('material_return_items', function (Blueprint $table) {
            $table->dropIndex(['stockId', 'custodyType']);
            $table->dropColumn(['custodyType', 'custodyHolderId']);
        });
    }
};
