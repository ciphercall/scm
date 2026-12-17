<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sectors', function (Blueprint $table) {
            $table->unsignedInteger('sectorCode')->nullable()->unique()->after('id');
            $table->index('sectorCode');

            $table->timestamp('synced_at')->nullable()->after('status');
            $table->string('source', 32)->nullable()->after('synced_at');
        });
    }

    public function down(): void
    {
        Schema::table('sectors', function (Blueprint $table) {
            $table->dropUnique(['sectorCode']);
            $table->dropIndex(['sectorCode']);
            $table->dropColumn(['sectorCode', 'synced_at', 'source']);
        });
    }
};
