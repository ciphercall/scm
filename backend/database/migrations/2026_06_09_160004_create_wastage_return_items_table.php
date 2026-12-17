<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('wastage_return_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('wastageId')->constrained('wastages')->cascadeOnDelete();
            $table->foreignId('wastageItemId')->constrained('wastage_items')->cascadeOnDelete();
            $table->decimal('returnQty', 15, 4)->default(0);
            $table->foreignId('returnSectorId')->constrained('sectors');
            $table->string('stockCondition', 20)->default('good');
            $table->foreignId('returnedBy')->constrained('users');
            $table->timestamp('returnedAt');
            $table->text('remarks')->nullable();
            $table->timestamps();

            $table->index(['wastageId', 'wastageItemId']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('wastage_return_items');
    }
};
