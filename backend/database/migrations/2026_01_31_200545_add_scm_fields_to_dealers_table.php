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
        Schema::table('dealers', function (Blueprint $table) {
            $table->string('supplierCode')->nullable()->unique()->after('id');
            $table->enum('vendorType', ['manufacturer', 'distributor', 'retailer', 'service', 'importer'])->default('distributor')->after('supplierCode');

            $table->string('tinNo')->nullable()->after('vendorType');
            $table->string('vatNo')->nullable()->after('tinNo');
            $table->string('binNo')->nullable()->after('vatNo');
            $table->date('tradeLicenseExpiry')->nullable()->after('tradeLicenseNo');

            $table->json('bankInfo')->nullable()->after('tradeLicenseExpiry');

            $table->string('paymentTerms')->nullable()->after('bankInfo');
            $table->integer('paymentTermDays')->default(30)->after('paymentTerms');
            $table->decimal('creditLimit', 15, 2)->default(0)->after('paymentTermDays');
            $table->decimal('currentBalance', 15, 2)->default(0)->after('creditLimit');

            $table->boolean('isApprovedVendor')->default(false)->after('currentBalance');
            $table->date('approvalDate')->nullable()->after('isApprovedVendor');
            $table->foreignId('approvedBy')->nullable()->constrained('users')->nullOnDelete()->after('approvalDate');
            $table->decimal('rating', 3, 2)->default(0)->after('approvedBy');
            $table->integer('totalOrders')->default(0)->after('rating');
            $table->integer('totalDeliveries')->default(0)->after('totalOrders');
            $table->decimal('onTimeDeliveryRate', 5, 2)->default(0)->after('totalDeliveries');
            $table->decimal('qualityRating', 3, 2)->default(0)->after('onTimeDeliveryRate');
            $table->decimal('defectRate', 5, 2)->default(0)->after('qualityRating');

            $table->integer('averageLeadTime')->default(0)->after('defectRate');
            $table->integer('minLeadTime')->nullable()->after('averageLeadTime');
            $table->integer('maxLeadTime')->nullable()->after('minLeadTime');

            $table->json('productCategories')->nullable()->after('maxLeadTime');
            $table->boolean('isLocalVendor')->default(true)->after('productCategories');
            $table->string('countryOfOrigin')->default('BD')->after('isLocalVendor');

            $table->string('primaryContactName')->nullable()->after('countryOfOrigin');
            $table->string('primaryContactPhone')->nullable()->after('primaryContactName');
            $table->string('primaryContactEmail')->nullable()->after('primaryContactPhone');
            $table->string('salesContactName')->nullable()->after('primaryContactEmail');
            $table->string('salesContactPhone')->nullable()->after('salesContactName');
            $table->string('accountsContactName')->nullable()->after('salesContactPhone');
            $table->string('accountsContactPhone')->nullable()->after('accountsContactName');
            $table->string('website')->nullable()->after('accountsContactPhone');

            $table->text('billingAddress')->nullable()->after('website');

            $table->text('internalNotes')->nullable()->after('billingAddress');
            $table->json('documents')->nullable()->after('internalNotes');
            $table->json('certifications')->nullable()->after('documents');

            $table->index('supplierCode');
            $table->index('isApprovedVendor');
            $table->index('rating');
            $table->index('vendorType');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('dealers', function (Blueprint $table) {
            $table->dropForeign(['approvedBy']);
            $table->dropIndex(['supplierCode']);
            $table->dropIndex(['isApprovedVendor']);
            $table->dropIndex(['rating']);
            $table->dropIndex(['vendorType']);
            $table->dropColumn([
                'supplierCode',
                'vendorType',
                'tinNo',
                'vatNo',
                'binNo',
                'tradeLicenseExpiry',
                'bankInfo',
                'paymentTerms',
                'paymentTermDays',
                'creditLimit',
                'currentBalance',
                'isApprovedVendor',
                'approvalDate',
                'approvedBy',
                'rating',
                'totalOrders',
                'totalDeliveries',
                'onTimeDeliveryRate',
                'qualityRating',
                'defectRate',
                'averageLeadTime',
                'minLeadTime',
                'maxLeadTime',
                'productCategories',
                'isLocalVendor',
                'countryOfOrigin',
                'primaryContactName',
                'primaryContactPhone',
                'primaryContactEmail',
                'salesContactName',
                'salesContactPhone',
                'accountsContactName',
                'accountsContactPhone',
                'website',
                'billingAddress',
                'internalNotes',
                'documents',
                'certifications',
            ]);
        });
    }
};
