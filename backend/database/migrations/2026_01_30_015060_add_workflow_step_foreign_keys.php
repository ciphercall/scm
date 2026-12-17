<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('workflow_steps', function (Blueprint $table) {
            $table->foreign('workflowId')->references('id')->on('workflows')->onDelete('cascade');
            $table->foreign('roleId')->references('id')->on('roles');
            $table->foreign('userId')->references('id')->on('users');
            $table->foreign('departmentId')->references('id')->on('departments');
            $table->foreign('sectorId')->references('id')->on('sectors');
            $table->foreign('categoryId')->references('id')->on('categories');
            $table->foreign('escalateToUserId')->references('id')->on('users');
        });
    }

    public function down(): void
    {
        Schema::table('workflow_steps', function (Blueprint $table) {
            $table->dropForeign(['workflowId']);
            $table->dropForeign(['roleId']);
            $table->dropForeign(['userId']);
            $table->dropForeign(['departmentId']);
            $table->dropForeign(['sectorId']);
            $table->dropForeign(['categoryId']);
            $table->dropForeign(['escalateToUserId']);
        });
    }
};
