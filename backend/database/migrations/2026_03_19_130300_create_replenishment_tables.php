<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('reorder_policies')) {
            Schema::create('reorder_policies', function (Blueprint $table) {
                $table->id();
                $table->foreignId('companyId')->constrained('companies');
                $table->foreignId('productId')->constrained('products');
                $table->foreignId('sectorId')->nullable()->constrained('sectors')->nullOnDelete();
                $table->foreignId('vendorId')->nullable()->constrained('vendors')->nullOnDelete();
                $table->decimal('dailyDemandRate', 15, 4)->default(0);
                $table->integer('leadTimeDays')->default(0);
                $table->decimal('safetyStockQty', 15, 4)->default(0);
                $table->decimal('reorderPointQty', 15, 4)->default(0);
                $table->decimal('preferredOrderQty', 15, 4)->default(0);
                $table->boolean('isActive')->default(true);
                $table->text('remarks')->nullable();
                $table->foreignId('createdBy')->constrained('users');
                $table->timestamps();

                $table->unique(['companyId', 'productId', 'sectorId'], 'uq_reorder_policy_company_product_sector');
            });
        } else {
            DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS uq_reorder_policy_company_product_sector ON reorder_policies ("companyId", "productId", "sectorId")');
        }

        if (!Schema::hasTable('replenishment_recommendations')) {
            Schema::create('replenishment_recommendations', function (Blueprint $table) {
                $table->id();
                $table->foreignId('companyId')->constrained('companies');
                $table->foreignId('productId')->constrained('products');
                $table->foreignId('sectorId')->nullable()->constrained('sectors')->nullOnDelete();
                $table->foreignId('vendorId')->nullable()->constrained('vendors')->nullOnDelete();
                $table->foreignId('policyId')->nullable()->constrained('reorder_policies')->nullOnDelete();
                $table->foreignId('convertedRequestId')->nullable()->constrained('product_requests')->nullOnDelete();
                $table->decimal('currentAvailableQty', 15, 4)->default(0);
                $table->decimal('onOrderQty', 15, 4)->default(0);
                $table->decimal('inTransitQty', 15, 4)->default(0);
                $table->decimal('dailyDemandRate', 15, 4)->default(0);
                $table->decimal('stockCoverDays', 15, 2)->default(0);
                $table->integer('leadTimeDays')->default(0);
                $table->decimal('recommendedQty', 15, 4)->default(0);
                $table->enum('status', ['open', 'reviewed', 'converted', 'dismissed'])->default('open');
                $table->text('reason')->nullable();
                $table->timestamps();

                $table->index(['companyId', 'status']);
            });
        } else {
            if (!Schema::hasColumn('replenishment_recommendations', 'vendorId')) {
                Schema::table('replenishment_recommendations', function (Blueprint $table) {
                    $table->foreignId('vendorId')->nullable()->constrained('vendors')->nullOnDelete();
                });
            }

            if (!Schema::hasColumn('replenishment_recommendations', 'convertedRequestId')) {
                Schema::table('replenishment_recommendations', function (Blueprint $table) {
                    $table->foreignId('convertedRequestId')->nullable()->constrained('product_requests')->nullOnDelete();
                });
            }

            DB::statement('CREATE INDEX IF NOT EXISTS replenishment_recommendations_companyid_status_index ON replenishment_recommendations ("companyId", status)');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('replenishment_recommendations');
        Schema::dropIfExists('reorder_policies');
    }
};