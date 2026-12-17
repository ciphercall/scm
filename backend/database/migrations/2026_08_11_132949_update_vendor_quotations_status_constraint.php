<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('
            ALTER TABLE vendor_quotations
            DROP CONSTRAINT IF EXISTS vendor_quotations_status_check
        ');

        DB::statement("
            ALTER TABLE vendor_quotations
            ADD CONSTRAINT vendor_quotations_status_check
            CHECK (
                status::text = ANY (
                    ARRAY[
                        'draft',
                        'pending_approval',
                        'approved',
                        'submitted',
                        'under_review',
                        'shortlisted',
                        'selected',
                        'rejected',
                        'expired',
                        'cancelled'
                    ]
                )
            )
        ");
    }

    public function down(): void
    {
        DB::statement('
            ALTER TABLE vendor_quotations
            DROP CONSTRAINT IF EXISTS vendor_quotations_status_check
        ');

        DB::statement("
            ALTER TABLE vendor_quotations
            ADD CONSTRAINT vendor_quotations_status_check
            CHECK (
                status::text = ANY (
                    ARRAY[
                        'draft',
                        'pending_approval',
                        'approved',
                        'submitted',
                        'under_review',
                        'shortlisted',
                        'selected',
                        'rejected',
                        'expired'
                    ]
                )
            )
        ");
    }
};