<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('rfqs', function (Blueprint $table) {
            $table->foreignId('updatedBy')->nullable()->after('createdBy')->constrained('users');
            $table->foreignId('submittedBy')->nullable()->after('updatedBy')->constrained('users');
            $table->foreignId('approvedBy')->nullable()->after('submittedBy')->constrained('users');
        });
    }

    public function down(): void
    {
        Schema::table('rfqs', function (Blueprint $table) {
            $table->dropConstrainedForeignId('updatedBy');
            $table->dropConstrainedForeignId('submittedBy');
            $table->dropConstrainedForeignId('approvedBy');
        });
    }
};
