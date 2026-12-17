<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('rfqs', function (Blueprint $table) {
            $table->string('targetVendorCategory')->default('all')->after('instructions');
            $table->string('targetVendorType')->default('all')->after('targetVendorCategory');
            $table->index(['targetVendorCategory', 'targetVendorType'], 'rfqs_target_vendor_scope_index');
        });

        Schema::table('rfq_vendors', function (Blueprint $table) {
            $table->string('invitationToken', 64)->nullable()->unique()->after('vendorId');
            $table->timestamp('invitationExpiresAt')->nullable()->after('respondedAt');
            $table->string('emailSentTo')->nullable()->after('invitationExpiresAt');
            $table->timestamp('emailSentAt')->nullable()->after('emailSentTo');
        });

        Schema::table('vendor_quotations', function (Blueprint $table) {
            $table->foreignId('rfqVendorId')->nullable()->after('vendorId')->constrained('rfq_vendors')->nullOnDelete();
            $table->string('submissionSource')->default('internal')->after('status');
            $table->string('submittedByName')->nullable()->after('submissionSource');
            $table->string('submittedByEmail')->nullable()->after('submittedByName');
        });

        DB::statement('ALTER TABLE "vendor_quotations" ALTER COLUMN "createdBy" DROP NOT NULL');

        DB::table('rfqs')->update([
            'targetVendorCategory' => 'all',
            'targetVendorType' => 'all',
        ]);

        DB::table('vendor_quotations')->update([
            'submissionSource' => 'internal',
        ]);
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE "vendor_quotations" ALTER COLUMN "createdBy" SET NOT NULL');

        Schema::table('vendor_quotations', function (Blueprint $table) {
            $table->dropConstrainedForeignId('rfqVendorId');
            $table->dropColumn(['submissionSource', 'submittedByName', 'submittedByEmail']);
        });

        Schema::table('rfq_vendors', function (Blueprint $table) {
            $table->dropUnique(['invitationToken']);
            $table->dropColumn(['invitationToken', 'invitationExpiresAt', 'emailSentTo', 'emailSentAt']);
        });

        Schema::table('rfqs', function (Blueprint $table) {
            $table->dropIndex('rfqs_target_vendor_scope_index');
            $table->dropColumn(['targetVendorCategory', 'targetVendorType']);
        });
    }
};