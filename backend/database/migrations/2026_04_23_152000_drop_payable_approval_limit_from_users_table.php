<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('users') || !Schema::hasColumn('users', 'payableApprovalLimit')) {
            return;
        }

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('payableApprovalLimit');
        });
    }

    public function down(): void
    {
        if (!Schema::hasTable('users') || Schema::hasColumn('users', 'payableApprovalLimit')) {
            return;
        }

        Schema::table('users', function (Blueprint $table) {
            $table->decimal('payableApprovalLimit', 15, 2)
                ->nullable()
                ->after('note');
        });
    }
};