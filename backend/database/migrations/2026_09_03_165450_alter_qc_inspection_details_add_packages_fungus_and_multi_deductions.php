<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Add new columns
        Schema::table('qc_inspection_details', function (Blueprint $table) {
            $table->integer('packagesQty')->nullable()->after('id');
            $table->decimal('packagesWeight', 12, 2)->nullable()->after('packagesQty');
            $table->decimal('fungus', 12, 2)->nullable()->after('packagesWeight');

            // New JSONB column to hold multiple deductions per item
            $table->jsonb('deductions')->nullable()->after('fungus');
        });

        // 2. Migrate existing single-deduction data into the new JSONB column
        if (Schema::hasColumn('qc_inspection_details', 'deductionType')) {
            DB::table('qc_inspection_details')
                ->whereNotNull('deductionType')
                ->orderBy('id')
                ->chunkById(200, function ($rows) {
                    foreach ($rows as $row) {
                        $deductions = [[
                            'deductionType'          => $row->deductionType,
                            'deductionQtyFlat'        => $row->deductionQtyFlat,
                            'deductionQtyPercentage'  => $row->deductionQtyPercentage,
                        ]];

                        DB::table('qc_inspection_details')
                            ->where('id', $row->id)
                            ->update(['deductions' => json_encode($deductions)]);
                    }
                });
        }

        // 3. Drop old single-value deduction columns
        Schema::table('qc_inspection_details', function (Blueprint $table) {
            if (Schema::hasColumn('qc_inspection_details', 'deductionType')) {
                $table->dropColumn('deductionType');
            }
            if (Schema::hasColumn('qc_inspection_details', 'deductionQtyFlat')) {
                $table->dropColumn('deductionQtyFlat');
            }
            if (Schema::hasColumn('qc_inspection_details', 'deductionQtyPercentage')) {
                $table->dropColumn('deductionQtyPercentage');
            }
        });
    }

    public function down(): void
    {
        // 1. Re-add old columns
        Schema::table('qc_inspection_details', function (Blueprint $table) {
            $table->string('deductionType')->nullable()->after('fungus');
            $table->decimal('deductionQtyFlat', 12, 2)->nullable()->after('deductionType');
            $table->decimal('deductionQtyPercentage', 5, 2)->nullable()->after('deductionQtyFlat');
        });

        // 2. Best-effort: push first deduction entry back into old columns
        if (Schema::hasColumn('qc_inspection_details', 'deductions')) {
            DB::table('qc_inspection_details')
                ->whereNotNull('deductions')
                ->orderBy('id')
                ->chunkById(200, function ($rows) {
                    foreach ($rows as $row) {
                        $deductions = json_decode($row->deductions, true);
                        $first = $deductions[0] ?? null;

                        if ($first) {
                            DB::table('qc_inspection_details')
                                ->where('id', $row->id)
                                ->update([
                                    'deductionType'         => $first['deductionType'] ?? null,
                                    'deductionQtyFlat'       => $first['deductionQtyFlat'] ?? null,
                                    'deductionQtyPercentage' => $first['deductionQtyPercentage'] ?? null,
                                ]);
                        }
                    }
                });
        }

        // 3. Drop new columns
        Schema::table('qc_inspection_details', function (Blueprint $table) {
            $table->dropColumn(['packagesQty', 'packagesWeight', 'fungus', 'deductions']);
        });
    }
};