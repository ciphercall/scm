<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('qc_challan_lots')) {
            Schema::create('qc_challan_lots', function (Blueprint $table) {
                $table->id();
                $table->foreignId('companyId')->constrained('companies');
                $table->string('challanNo', 100);
                $table->string('lotNo', 50)->unique();
                $table->timestamps();

                $table->unique(['companyId', 'challanNo'], 'qc_challan_lots_company_challan_unique');
            });
        }

        if (Schema::hasTable('qc_inspections')) {
            Schema::table('qc_inspections', function (Blueprint $table) {
                if (!Schema::hasColumn('qc_inspections', 'warrantyDays')) {
                    $table->unsignedInteger('warrantyDays')->nullable()->after('expiryDate');
                }
            });

            Schema::table('qc_inspections', function (Blueprint $table) {
                $sm = Schema::getConnection()->getSchemaBuilder();
                $indexes = collect($sm->getIndexes('qc_inspections'))->pluck('name');
                if (!$indexes->contains('qc_inspections_batchno_unique')) {
                    $table->unique('batchNo', 'qc_inspections_batchno_unique');
                }
            });
        }

        if (Schema::hasTable('qc_chunk_logs') && !Schema::hasColumn('qc_chunk_logs', 'lotNo')) {
            Schema::table('qc_chunk_logs', function (Blueprint $table) {
                $table->string('lotNo', 50)->nullable()->after('challanNo');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('qc_chunk_logs') && Schema::hasColumn('qc_chunk_logs', 'lotNo')) {
            Schema::table('qc_chunk_logs', function (Blueprint $table) {
                $table->dropColumn('lotNo');
            });
        }

        if (Schema::hasTable('qc_inspections')) {
            Schema::table('qc_inspections', function (Blueprint $table) {
                $sm = Schema::getConnection()->getSchemaBuilder();
                $indexes = collect($sm->getIndexes('qc_inspections'))->pluck('name');
                if ($indexes->contains('qc_inspections_batchno_unique')) {
                    $table->dropUnique('qc_inspections_batchno_unique');
                }
                if (Schema::hasColumn('qc_inspections', 'warrantyDays')) {
                    $table->dropColumn('warrantyDays');
                }
            });
        }

        Schema::dropIfExists('qc_challan_lots');
    }
};
