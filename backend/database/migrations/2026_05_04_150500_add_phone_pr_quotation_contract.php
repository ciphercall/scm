<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('vendor_quotations', function (Blueprint $table) {
            $table->foreignId('prId')->nullable()->after('rfqId')->constrained('purchase_requisitions')->nullOnDelete();
            $table->foreignId('companyId')->nullable()->after('vendorId')->constrained('companies')->nullOnDelete();
            $table->foreignId('sectorId')->nullable()->after('companyId')->constrained('sectors')->nullOnDelete();
            $table->string('captureSource')->default('rfq')->after('submissionSource');
        });

        // Allow RFQ-less quotations while keeping uniqueness for RFQ-linked rows.
        DB::statement('ALTER TABLE "vendor_quotations" ALTER COLUMN "rfqId" DROP NOT NULL');
        DB::statement('ALTER TABLE "vendor_quotations" DROP CONSTRAINT IF EXISTS "vendor_quotations_rfqid_vendorid_unique"');
        DB::statement('CREATE UNIQUE INDEX "vendor_quotations_rfq_vendor_unique_not_null" ON "vendor_quotations" ("rfqId", "vendorId") WHERE "rfqId" IS NOT NULL');

        // Extend status contract for phone/manual approval pipeline.
        DB::statement('ALTER TABLE "vendor_quotations" DROP CONSTRAINT IF EXISTS "vendor_quotations_status_check"');
        DB::statement('ALTER TABLE "vendor_quotations" ADD CONSTRAINT "vendor_quotations_status_check" CHECK ("status" IN (\'draft\', \'pending_approval\', \'approved\', \'submitted\', \'under_review\', \'shortlisted\', \'selected\', \'rejected\', \'expired\'))');

        Schema::table('vendor_quotation_items', function (Blueprint $table) {
            $table->foreignId('prItemId')->nullable()->after('rfqItemId')->constrained('purchase_requisition_items')->nullOnDelete();
        });
        DB::statement('ALTER TABLE "vendor_quotation_items" ALTER COLUMN "rfqItemId" DROP NOT NULL');

        Schema::create('vendor_quotation_approvals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('quotationId')->constrained('vendor_quotations')->onDelete('cascade');
            $table->integer('stepOrder');
            $table->string('stepName');
            $table->foreignId('assignedToUserId')->constrained('users');
            $table->foreignId('actedByUserId')->nullable()->constrained('users');
            $table->enum('status', ['pending', 'approved', 'rejected', 'skipped'])->default('pending');
            $table->text('comments')->nullable();
            $table->timestamp('assignedAt');
            $table->timestamp('actedAt')->nullable();
            $table->timestamps();

            $table->index(['quotationId', 'status'], 'vendor_quotation_approvals_quote_status_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vendor_quotation_approvals');

        Schema::table('vendor_quotation_items', function (Blueprint $table) {
            $table->dropConstrainedForeignId('prItemId');
        });
        DB::statement('ALTER TABLE "vendor_quotation_items" ALTER COLUMN "rfqItemId" SET NOT NULL');

        DB::statement('DROP INDEX IF EXISTS "vendor_quotations_rfq_vendor_unique_not_null"');
        DB::statement('ALTER TABLE "vendor_quotations" ADD CONSTRAINT "vendor_quotations_rfqid_vendorid_unique" UNIQUE ("rfqId", "vendorId")');
        DB::statement('ALTER TABLE "vendor_quotations" ALTER COLUMN "rfqId" SET NOT NULL');

        DB::statement('ALTER TABLE "vendor_quotations" DROP CONSTRAINT IF EXISTS "vendor_quotations_status_check"');
        DB::statement('ALTER TABLE "vendor_quotations" ADD CONSTRAINT "vendor_quotations_status_check" CHECK ("status" IN (\'draft\', \'submitted\', \'under_review\', \'shortlisted\', \'selected\', \'rejected\', \'expired\'))');

        Schema::table('vendor_quotations', function (Blueprint $table) {
            $table->dropConstrainedForeignId('prId');
            $table->dropConstrainedForeignId('companyId');
            $table->dropConstrainedForeignId('sectorId');
            $table->dropColumn('captureSource');
        });
    }
};
