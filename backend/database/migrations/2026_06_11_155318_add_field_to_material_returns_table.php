<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('material_returns', function (Blueprint $table) {
            $table->dropForeign(['departmentId']);
        });

        // departmentId previously referenced sectors; clear values with no departments row.
        DB::statement('
            UPDATE material_returns
            SET "departmentId" = NULL
            WHERE "departmentId" IS NOT NULL
            AND "departmentId" NOT IN (SELECT id FROM departments)
        ');

        Schema::table('material_returns', function (Blueprint $table) {
            /** Recreate correct FK: departmentId -> departments(id) */
            $table->foreign('departmentId')
                ->references('id')
                ->on('departments')
                ->nullOnDelete();
            
           

            /**
             * 2. Add returnType  ID (dynamic reference)
             */
            $table->integer('returnTypeId')
                ->nullable()
                ->index()
                ->after('returnType');

            /**
             * 3. Add Flock ID (relation to flocks table)
             */
           $table->bigInteger('flockId')
                ->nullable()
                ->after('returnTypeId');

            $table->bigInteger('vehicleId')
                  ->nullable()
                  ->after('returnTypeId'); 
        

        $table->bigInteger('employeeId')
                  ->nullable()
                  ->after('returnTypeId'); 


        });
      
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('material_returns', function (Blueprint $table) {
             $table->dropColumn('employeeId');
        });
    }
};
