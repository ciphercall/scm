<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('vendor_contract_items', function (Blueprint $table) {
            $table->bigIncrements('id');

            $table->unsignedBigInteger('contract_id')->index();
            $table->unsignedBigInteger('product_id')->index();

            $table->decimal('contract_price', 18, 2);
            $table->jsonb('rebate')->nullable();

            $table->timestamps();

            $table->unique(['contract_id', 'product_id'], 'uq_vendor_contract_item');

            $table->foreign('contract_id')->references('id')->on('vendor_contracts')->onDelete('cascade');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vendor_contract_items');

    }
};
