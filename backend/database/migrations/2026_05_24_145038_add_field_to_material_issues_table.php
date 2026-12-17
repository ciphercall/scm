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
        Schema::table('material_issues', function (Blueprint $table) {

            /** * Remove old FK: * departmentId -> sectors(id) */

             $table->dropForeign(['departmentId']); 
             
             /** * Recreate correct FK: * departmentId -> departments(id) */ 
            $table->foreign('departmentId') ->references('id') ->on('departments') ->nullOnDelete(); 
            
           

            /**
             * 2. Add Issue Type ID (dynamic reference)
             */
            $table->integer('issueTypeId')
                ->nullable()
                ->index()
                ->after('issueType');

            /**
             * 3. Add Flock ID (relation to flocks table)
             */
           $table->bigInteger('flockId')
                ->nullable()
                ->after('issueTypeId');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('material_issues', function (Blueprint $table) {

            $table->dropForeign(['flockId']);
            $table->dropColumn('flockId');

            $table->dropColumn('issueTypeId');

            // Revert department relation (optional)
            $table->foreignId('departmentId')
                ->nullable()
                ->constrained('sectors')
                ->change();
        });
    }
};