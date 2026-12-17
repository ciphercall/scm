<?php

use App\Models\ScrapSaleReturnItem;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Units returned to stock are now the scrap units a sale is NOT selling, so a return row can
 * belong to a product that has no line on the sale. Allow scrapSaleItemId to be empty.
 * (Safe to run if the column is already nullable.)
 */
return new class extends Migration
{
    public function up(): void
    {
        $table = (new ScrapSaleReturnItem())->getTable();

        DB::statement('ALTER TABLE "' . $table . '" ALTER COLUMN "scrapSaleItemId" DROP NOT NULL');
    }

    public function down(): void
    {
        // Left nullable on purpose: rows without a sale line may exist.
    }
};
