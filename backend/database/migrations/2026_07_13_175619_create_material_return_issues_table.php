<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    
    public function up(): void
    {
        Schema::create('material_return_issues', function (Blueprint $table) {
            $table->id();
            $table->foreignId('materialReturnId')
                ->constrained('material_returns')
                ->cascadeOnDelete();
            $table->foreignId('issueId')
                ->constrained('material_issues')
                ->cascadeOnDelete();
            $table->timestamps();

            $table->unique(['materialReturnId', 'issueId']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('material_return_issues');
    }
};
