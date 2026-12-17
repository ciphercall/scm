<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('quarantine_return_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('quarantineEntryId')->constrained('quarantine_entries')->cascadeOnDelete();
            $table->foreignId('quarantineItemId')->constrained('quarantine_items')->cascadeOnDelete();
            $table->decimal('returnQty', 15, 4)->default(0);
            $table->foreignId('returnSectorId')->constrained('sectors');
            $table->string('returnDestination', 30);
            $table->string('stockCondition', 20)->default('good');
            $table->foreignId('returnedBy')->constrained('users');
            $table->timestamp('returnedAt');
            $table->text('remarks')->nullable();
            $table->timestamps();

            $table->index(['quarantineEntryId', 'quarantineItemId']);
        });

        Schema::create('repair_return_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('repairOrderId')->constrained('repair_orders')->cascadeOnDelete();
            $table->foreignId('repairOrderItemId')->constrained('repair_order_items')->cascadeOnDelete();
            $table->decimal('returnQty', 15, 4)->default(0);
            $table->foreignId('returnSectorId')->constrained('sectors');
            $table->string('returnDestination', 30);
            $table->string('stockCondition', 20)->default('used');
            $table->foreignId('returnedBy')->constrained('users');
            $table->timestamp('returnedAt');
            $table->text('remarks')->nullable();
            $table->timestamps();

            $table->index(['repairOrderId', 'repairOrderItemId']);
        });

        Schema::create('warranty_claim_return_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('warrantyClaimId')->constrained('warranty_claims')->cascadeOnDelete();
            $table->foreignId('warrantyClaimItemId')->constrained('warranty_claim_items')->cascadeOnDelete();
            $table->decimal('returnQty', 15, 4)->default(0);
            $table->foreignId('returnSectorId')->constrained('sectors');
            $table->string('returnDestination', 30);
            $table->string('stockCondition', 20)->default('good');
            $table->foreignId('returnedBy')->constrained('users');
            $table->timestamp('returnedAt');
            $table->text('remarks')->nullable();
            $table->timestamps();

            $table->index(['warrantyClaimId', 'warrantyClaimItemId']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('warranty_claim_return_items');
        Schema::dropIfExists('repair_return_items');
        Schema::dropIfExists('quarantine_return_items');
    }
};
