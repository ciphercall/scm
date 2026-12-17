<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('vendor_review_cycles')) {
            Schema::create('vendor_review_cycles', function (Blueprint $table) {
                $table->id();
                $table->foreignId('companyId')->constrained('companies');
                $table->foreignId('vendorId')->constrained('vendors');
                $table->date('periodStart');
                $table->date('periodEnd');
                $table->enum('status', ['open', 'reviewed', 'closed'])->default('open');
                $table->text('summary')->nullable();
                $table->timestamps();

                $table->unique(['companyId', 'vendorId', 'periodStart', 'periodEnd'], 'uq_vendor_review_cycle_period');
            });
        } else {
            DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS uq_vendor_review_cycle_period ON vendor_review_cycles ("companyId", "vendorId", "periodStart", "periodEnd")');
        }

        if (!Schema::hasTable('vendor_scorecards')) {
            Schema::create('vendor_scorecards', function (Blueprint $table) {
                $table->id();
                $table->string('scorecardNo')->unique();
                $table->foreignId('companyId')->constrained('companies');
                $table->foreignId('vendorId')->constrained('vendors');
                $table->foreignId('productId')->nullable()->constrained('products')->nullOnDelete();
                $table->foreignId('categoryId')->nullable()->constrained('categories')->nullOnDelete();
                $table->foreignId('reviewCycleId')->nullable()->constrained('vendor_review_cycles')->nullOnDelete();
                $table->decimal('totalScore', 8, 2)->default(0);
                $table->decimal('maxScore', 8, 2)->default(100);
                $table->date('scoreDate');
                $table->enum('status', ['draft', 'calculated', 'reviewed', 'approved'])->default('draft');
                $table->text('remarks')->nullable();
                $table->foreignId('createdBy')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();

                $table->index(['companyId', 'vendorId', 'productId']);
            });
        } else {
            if (!Schema::hasColumn('vendor_scorecards', 'reviewCycleId')) {
                Schema::table('vendor_scorecards', function (Blueprint $table) {
                    $table->foreignId('reviewCycleId')->nullable()->constrained('vendor_review_cycles')->nullOnDelete();
                });
            }

            DB::statement('CREATE INDEX IF NOT EXISTS vendor_scorecards_companyid_vendorid_productid_index ON vendor_scorecards ("companyId", "vendorId", "productId")');
        }

        if (!Schema::hasTable('vendor_score_factors')) {
            Schema::create('vendor_score_factors', function (Blueprint $table) {
                $table->id();
                $table->string('factorCode')->unique();
                $table->string('factorName');
                $table->decimal('weightPercent', 5, 2)->default(0);
                $table->boolean('isActive')->default(true);
                $table->text('description')->nullable();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('vendor_product_scores')) {
            Schema::create('vendor_product_scores', function (Blueprint $table) {
                $table->id();
                $table->foreignId('scorecardId')->constrained('vendor_scorecards')->cascadeOnDelete();
                $table->foreignId('factorId')->constrained('vendor_score_factors');
                $table->decimal('rawValue', 15, 4)->default(0);
                $table->decimal('scoreValue', 8, 2)->default(0);
                $table->text('calculationNote')->nullable();
                $table->timestamps();

                $table->unique(['scorecardId', 'factorId']);
            });
        } else {
            DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS vendor_product_scores_scorecardid_factorid_unique ON vendor_product_scores ("scorecardId", "factorId")');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('vendor_product_scores');
        Schema::dropIfExists('vendor_score_factors');
        Schema::dropIfExists('vendor_scorecards');
        Schema::dropIfExists('vendor_review_cycles');
    }
};