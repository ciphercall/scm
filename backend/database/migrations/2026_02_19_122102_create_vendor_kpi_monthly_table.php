<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('vendor_kpi_monthly', function (Blueprint $table) {
            $table->bigIncrements('id');

            $table->unsignedBigInteger('company_id')->index();
            $table->unsignedBigInteger('vendor_id')->index();

            $table->integer('year')->index();
            $table->integer('month')->index();

            $table->integer('po_count')->default(0);
            $table->integer('grn_count')->default(0);
            $table->decimal('total_spend', 18, 2)->default(0);

            $table->decimal('ontime_delivery_rate', 5, 2)->default(0);
            $table->decimal('avg_lead_days', 8, 2)->default(0);
            $table->decimal('qc_pass_rate', 5, 2)->default(0);
            $table->decimal('defect_rate', 5, 2)->default(0);

            $table->timestamps();

            $table->unique(['company_id', 'vendor_id', 'year', 'month'], 'uq_vendor_kpi_company_vendor_ym');

            $table->foreign('vendor_id')->references('id')->on('vendors')->onDelete('cascade');
        });

        // Sorting helper indexes
        Schema::table('vendor_kpi_monthly', function (Blueprint $table) {
            $table->index(['company_id', 'total_spend'], 'idx_vendor_kpi_spend');
            $table->index(['company_id', 'ontime_delivery_rate'], 'idx_vendor_kpi_ontime');
            $table->index(['company_id', 'defect_rate'], 'idx_vendor_kpi_defect');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vendor_kpi_monthly');
    }
};