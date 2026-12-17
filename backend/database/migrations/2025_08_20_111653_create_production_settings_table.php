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
        Schema::create('production_settings', function (Blueprint $table) {
            $table->id();
            $table->string('settingID')->index();       // Index added
            $table->date('settingDate')->index();       // Index added
            $table->time('settingTime')->nullable();
            $table->string('flockNo')->nullable()->index();        // Index added
            $table->string('hatchNo')->nullable()->index();  // Index added
            $table->decimal('eggWeight', 8, 2)->nullable();
            $table->string('breed')->nullable();
            $table->date('transferDate')->nullable()->index(); // Index added
            $table->date('hatchDate')->nullable()->index(); // Index added
            $table->decimal('totalCandelling', 10, 2)->nullable();
            $table->decimal('transferBrusting', 10, 2)->nullable();
            $table->decimal('GradeA', 10, 2)->nullable()->index();
            $table->decimal('GradeB', 10, 2)->nullable()->index();
            $table->decimal('GradeC', 10, 2)->nullable()->index();
            $table->decimal('earlyMortality', 10, 2)->nullable();
            $table->decimal('lateMortality', 10, 2)->nullable();
            $table->decimal('pipLose', 10, 2)->nullable();
            $table->decimal('hatchBrusting', 10, 2)->nullable();
            $table->decimal('chicksWeight', 10, 2)->nullable();
            $table->string('completed')->nullable();
            $table->string('chicksType')->nullable();
            $table->string('chicksColor')->nullable();
            $table->string('cockChicksA')->nullable();
            $table->string('cockChicksB')->nullable();
            $table->string('hatchery')->nullable();
            $table->string('setterNo')->nullable();
            $table->string('setterColor')->nullable();
            $table->decimal('totalTray', 10, 2)->nullable();
            $table->decimal('totalEgg',10, 2)->nullable();
            $table->longText('note')->nullable();
            $table->longText('settingNote')->nullable();
            $table->string('status')->nullable()->index(); // Index added
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('production_settings');
    }
};
