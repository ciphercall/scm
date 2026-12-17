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
        Schema::create('approved_vendor_lists', function (Blueprint $table) {
            $table->id();
            $table->foreignId('vendorId')->constrained('dealers');
            $table->foreignId('categoryId')->nullable()->constrained('categories');
            $table->foreignId('productId')->nullable()->constrained('products');
            $table->foreignId('companyId')->constrained('companies');
            $table->date('approvalDate');
            $table->date('expiryDate')->nullable();
            $table->enum('status', ['active', 'suspended', 'expired', 'blacklisted'])->default('active');
            $table->text('reason')->nullable();
            $table->foreignId('approvedBy')->nullable()->constrained('users');
            $table->foreignId('createdBy')->constrained('users');
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['vendorId', 'categoryId', 'productId', 'companyId'], 'avl_unique');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('approved_vendor_lists');
    }
};
