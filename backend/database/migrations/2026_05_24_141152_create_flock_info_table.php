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
        Schema::create('flock_info', function (Blueprint $table) {
            $table->id();

            $table->string('flockName', 100);
            $table->string('flockType', 50)->nullable();
            $table->string('breed', 100)->nullable();
            $table->string('origin', 100)->nullable();

            $table->date('startDate')->nullable();
            
            $table->double('male', 15, 2)->default(0);
            $table->double('female', 15, 2)->default(0);

            $table->double('priceM', 10, 2)->default(0);
            $table->double('priceF', 10, 2)->default(0);

            $table->text('note')->nullable();

            $table->bigInteger('sectorId')->nullable();

            // Optional foreign key
            // $table->foreign('sectorId')->references('id')->on('sectors')->onDelete('set null');

            $table->string('chicksType', 100)->nullable();
            $table->text('others')->nullable();

            $table->bigInteger('crBy')->nullable();
            $table->bigInteger('appBy')->nullable();

            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('flock_info');
    }
};