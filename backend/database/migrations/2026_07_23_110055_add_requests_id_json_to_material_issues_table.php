<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        
        Schema::table('material_issues', function (Blueprint $table) {
            $table->json('requestIds')->nullable()->after('requestId');
        });

  
        DB::table('material_issues')
            ->whereNotNull('requestId')
            ->orderBy('id')
            ->each(function ($issue) {
                DB::table('material_issues')
                    ->where('id', $issue->id)
                    ->update(['requestIds' => json_encode([$issue->requestId])]);
            });

        Schema::table('material_issues', function (Blueprint $table) {
            $table->dropForeign(['requestId']);
            $table->dropColumn('requestId');
        });
    }

    public function down(): void
    {
        Schema::table('material_issues', function (Blueprint $table) {
            $table->foreignId('requestId')->nullable()->after('workOrderId')->constrained('product_requests');
        });

        DB::table('material_issues')
            ->whereNotNull('requestIds')
            ->orderBy('id')
            ->each(function ($issue) {
                $ids = json_decode($issue->requestIds, true) ?: [];
                if (!empty($ids)) {
                    DB::table('material_issues')
                        ->where('id', $issue->id)
                        ->update(['requestId' => $ids[0]]);
                }
            });

        Schema::table('material_issues', function (Blueprint $table) {
            $table->dropColumn('requestIds');
        });
    }
};
