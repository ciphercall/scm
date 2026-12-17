<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('employees', function (Blueprint $table) {
            if (! Schema::hasColumn('employees', 'hrm_employee_id')) {
                $table->unsignedBigInteger('hrm_employee_id')->nullable()->unique()->after('id');
            }
        });
    }

    public function down(): void
    {
        Schema::table('employees', function (Blueprint $table) {
            if (Schema::hasColumn('employees', 'hrm_employee_id')) {
                $table->dropUnique(['hrm_employee_id']);
                $table->dropColumn('hrm_employee_id');
            }
        });
    }
};
