<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('vendors', function (Blueprint $table) {
            $table->bigIncrements('id');

            $table->unsignedBigInteger('company_id')->index();
            $table->string('vendor_code', 30);
            $table->text('legal_name');
            $table->text('display_name');

            $table->text('phone')->nullable();
            $table->text('email')->nullable();

    	    $table->string('vendor_category', 20)->nullable()->index(); // Local , Fixed, International , contracts
     
            $table->string('vendor_type', 20)->default('supplier'); // supplier|service|contractor
            $table->string('status', 20)->default('active');        // active|inactive|suspended|blacklisted

            // Compliance IDs
            $table->string('tin_no', 50)->nullable();
            $table->string('vat_no', 50)->nullable();
            $table->string('bin_no', 50)->nullable();
            $table->string('trade_license_no', 80)->nullable();

            // Commercial
            $table->integer('payment_term_days')->default(0);
            $table->decimal('credit_limit', 18, 2)->default(0);
            $table->char('default_currency', 3)->default('BDT');

            // Approval & Risk
            $table->string('approval_status', 20)->default('draft'); // draft|pending|approved|rejected
            $table->string('risk_level', 20)->nullable()->default('medium'); // low|medium|high
     

            // Optional searchable denormalized text
            $table->text('search_text')->nullable();

            $table->unsignedBigInteger('created_by')->nullable()->index();
            $table->unsignedBigInteger('updated_by')->nullable()->index();

            $table->timestamps();
            $table->softDeletes();

            // Corporate: vendor_code should be unique per company
            $table->unique(['company_id', 'vendor_code'], 'uq_vendors_company_code');
        });

        // Sorting & filtering indexes
        DB::statement('CREATE INDEX IF NOT EXISTS idx_vendors_company_status ON vendors(company_id, status);');
        DB::statement('CREATE INDEX IF NOT EXISTS idx_vendors_company_approval ON vendors(company_id, approval_status);');
        DB::statement('CREATE INDEX IF NOT EXISTS idx_vendors_company_risk ON vendors(company_id, risk_level);');

    }

    public function down(): void
    {
        DB::statement('DROP INDEX IF EXISTS idx_vendors_display_trgm;');
        DB::statement('DROP INDEX IF EXISTS idx_vendors_company_display_lower;');
        DB::statement('DROP INDEX IF EXISTS idx_vendors_company_risk;');
        DB::statement('DROP INDEX IF EXISTS idx_vendors_company_approval;');
        DB::statement('DROP INDEX IF EXISTS idx_vendors_company_status;');

        Schema::dropIfExists('vendors');
    }
};
