<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('wastage_return_items', function (Blueprint $table) {
            $table->unsignedBigInteger('productId')->nullable()->after('wastageItemId');
            $table->string('batchNo')->nullable()->after('productId');
            $table->string('returnDestination')->nullable()->after('returnSectorId');
            // true = returned before approval, so the wastage line itself was reduced.
            $table->boolean('reducedLine')->default(false)->after('stockCondition');
        });

        // Pre-approval returns can delete a fully returned wastage line, so the link must not block that.
        DB::statement('ALTER TABLE wastage_return_items DROP CONSTRAINT IF EXISTS wastage_return_items_wastageitemid_foreign');
        DB::statement('ALTER TABLE wastage_return_items ALTER COLUMN "wastageItemId" DROP NOT NULL');
    }

    public function down(): void
    {
        Schema::table('wastage_return_items', function (Blueprint $table) {
            $table->dropColumn(['productId', 'batchNo', 'returnDestination', 'reducedLine']);
        });
    }
};
