<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('vendor_info', function (Blueprint $table) {
            $table->bigIncrements('id');

            $table->unsignedBigInteger('vendor_id')->index();
     
            $table->text('contact_name');
            $table->string('role', 30)->default('sales'); // sales|accounts|manager|support
            $table->boolean('is_default')->default(false);
     	    $table->text('bank_name');
            $table->text('branch_name')->nullable();
            $table->text('account_name');
            $table->text('account_no');
            $table->text('routing_no')->nullable();
            $table->text('swift_code')->nullable();
            $table->text('address_line1')->nullable();
            $table->text('address_line2')->nullable();
            $table->text('city')->nullable();
            $table->text('district')->nullable();
            $table->text('postal_code')->nullable();
            $table->char('country_code', 2)->default('BD');
            $table->string('zone', 20)->nullable();
            $table->text('alt_phone')->nullable();

            $table->string('status', 20)->default('active');

            $table->unsignedBigInteger('created_by')->nullable()->index();
            $table->unsignedBigInteger('updated_by')->nullable()->index();

            $table->timestamps();
            $table->softDeletes();

            $table->foreign('vendor_id')->references('id')->on('vendors')->onDelete('cascade');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vendor_info');
    }
};
