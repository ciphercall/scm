<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('stock_transfers', function (Blueprint $table) {

            $table->unsignedBigInteger('loadBy')
                ->nullable()
                ->after('toSectorId');

            $table->double('labourBill', 15, 2)
                ->default(0)
                ->after('loadBy');

            $table->unsignedBigInteger('labourGroupId')
                ->nullable()
                ->after('labourBill');

            $table->string('transportType')
                ->nullable()
                ->after('labourGroupId');

            $table->foreignId('accountHeadId')
                ->nullable()
                ->constrained('account_ledger_name')
                ->after('transportType');

            $table->foreignId('requestId')
                ->nullable()
                ->constrained('product_requests')
                ->after('accountHeadId');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('stock_transfers', function (Blueprint $table) {

            $table->dropForeign(['accountHeadId']);
            $table->dropForeign(['requestId']);

            $table->dropColumn([
                'loadBy',
                'labourBill',
                'labourGroupId',
                'transportType',
                'accountHeadId',
                'requestId'
            ]);
        });
    }
};