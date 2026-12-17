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
        Schema::create('user_data_access', function (Blueprint $table) {
            $table->id();
            $table->foreignId('userId')->constrained('users');
            $table->enum('accessType', ['sector', 'zone', 'company', 'project']);
            $table->unsignedBigInteger('accessId');
            $table->boolean('canView')->default(true);
            $table->boolean('canCreate')->default(false);
            $table->boolean('canEdit')->default(false);
            $table->boolean('canDelete')->default(false);
            $table->boolean('canApprove')->default(false);
            $table->foreignId('createdBy')->constrained('users');
            $table->timestamps();

            $table->unique(['userId', 'accessType', 'accessId']);
            $table->index(['userId', 'accessType']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('user_data_access');
    }
};
