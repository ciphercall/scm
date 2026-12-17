<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('uom_groups')) {
            Schema::create('uom_groups', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('code')->nullable();
            $table->unsignedBigInteger('referenceUnitId')->nullable();
            $table->unsignedBigInteger('companyId')->nullable();
            $table->string('status')->default('active');
            $table->text('note')->nullable();
            $table->unsignedBigInteger('crBy')->nullable();
            $table->unsignedBigInteger('appBy')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('referenceUnitId')->references('id')->on('units')->nullOnDelete();
            $table->foreign('companyId')->references('id')->on('companies')->nullOnDelete();
            $table->foreign('crBy')->references('id')->on('users')->nullOnDelete();
            $table->foreign('appBy')->references('id')->on('users')->nullOnDelete();
            });
        }

        if (!Schema::hasTable('uom_group_units')) {
            Schema::create('uom_group_units', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('uomGroupId');
            $table->unsignedBigInteger('unitId');
            $table->decimal('conversionFactorToReference', 20, 8)->default(1);
            $table->boolean('isActive')->default(true);
            $table->timestamps();

            $table->foreign('uomGroupId')->references('id')->on('uom_groups')->cascadeOnDelete();
            $table->foreign('unitId')->references('id')->on('units')->cascadeOnDelete();
            $table->unique(['uomGroupId', 'unitId']);
            });
        }

        if (!Schema::hasTable('product_allowed_uoms')) {
            Schema::create('product_allowed_uoms', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('productId');
            $table->unsignedBigInteger('unitId');
            $table->timestamps();

            $table->foreign('productId')->references('id')->on('products')->cascadeOnDelete();
            $table->foreign('unitId')->references('id')->on('units')->cascadeOnDelete();
            $table->unique(['productId', 'unitId']);
            });
        }

        Schema::table('products', function (Blueprint $table) {
            if (!Schema::hasColumn('products', 'uomGroupId')) {
                $table->unsignedBigInteger('uomGroupId')->nullable()->after('unitId');
            }
            if (!Schema::hasColumn('products', 'defaultPurchaseUomId')) {
                $table->unsignedBigInteger('defaultPurchaseUomId')->nullable()->after('uomGroupId');
            }
            if (!Schema::hasColumn('products', 'defaultIssueUomId')) {
                $table->unsignedBigInteger('defaultIssueUomId')->nullable()->after('defaultPurchaseUomId');
            }
            if (!Schema::hasColumn('products', 'defaultTransferUomId')) {
                $table->unsignedBigInteger('defaultTransferUomId')->nullable()->after('defaultIssueUomId');
            }
            if (!Schema::hasColumn('products', 'defaultSaleUomId')) {
                $table->unsignedBigInteger('defaultSaleUomId')->nullable()->after('defaultTransferUomId');
            }
        });

        if (Schema::hasTable('vendor_product_prices')) {
            Schema::table('vendor_product_prices', function (Blueprint $table) {
                if (!Schema::hasColumn('vendor_product_prices', 'purchaseUomId')) {
                    $table->unsignedBigInteger('purchaseUomId')->nullable()->after('unitPrice');
                    $table->decimal('conversionFactorToBase', 20, 8)->nullable()->after('purchaseUomId');
                    $table->foreign('purchaseUomId')->references('id')->on('units')->nullOnDelete();
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('vendor_product_prices')) {
            Schema::table('vendor_product_prices', function (Blueprint $table) {
                if (Schema::hasColumn('vendor_product_prices', 'purchaseUomId')) {
                    $table->dropForeign(['purchaseUomId']);
                    $table->dropColumn(['purchaseUomId', 'conversionFactorToBase']);
                }
            });
        }

        Schema::table('products', function (Blueprint $table) {
            $table->dropForeign(['uomGroupId']);
            $table->dropForeign(['defaultPurchaseUomId']);
            $table->dropForeign(['defaultIssueUomId']);
            $table->dropForeign(['defaultTransferUomId']);
            $table->dropForeign(['defaultSaleUomId']);
            $table->dropColumn([
                'uomGroupId',
                'defaultPurchaseUomId',
                'defaultIssueUomId',
                'defaultTransferUomId',
                'defaultSaleUomId',
            ]);
        });

        Schema::dropIfExists('product_allowed_uoms');
        Schema::dropIfExists('uom_group_units');
        Schema::dropIfExists('uom_groups');
    }
};
