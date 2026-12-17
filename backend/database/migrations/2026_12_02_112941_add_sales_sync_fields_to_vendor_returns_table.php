
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('vendor_returns', function (Blueprint $table) {
            $table->unsignedBigInteger('sales_transaction_id')
                ->nullable()
                ->after('id');

            $table->timestamp('sales_synced_at')
                ->nullable()
                ->after('sales_transaction_id');

            $table->unsignedBigInteger('sales_reversal_transaction_id')
                ->nullable()
                ->after('sales_synced_at');
        });
    }

    public function down(): void
    {
        Schema::table('vendor_returns', function (Blueprint $table) {
            $table->dropColumn([
                'sales_transaction_id',
                'sales_synced_at',
                'sales_reversal_transaction_id',
            ]);
        });
    }
};
