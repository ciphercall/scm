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
        Schema::create('accounts', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('code')->unique();  // Assuming 'code' should be unique for accounts
            $table->string('account_type');  // e.g., 'asset', 'liability', 'equity', 'income', 'expense' – you can make this an enum if needed
            $table->unsignedBigInteger('parent_account_id')->nullable();  // Self-referencing for hierarchical accounts
            $table->text('description')->nullable();
            $table->timestamps();
            $table->softDeletes();

            // Add foreign key for parent_account_id (self-referencing)
            $table->foreign('parent_account_id')->references('id')->on('accounts')->onDelete('cascade');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('accounts');
    }
};