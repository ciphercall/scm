<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE purchase_requisitions DROP CONSTRAINT IF EXISTS purchase_requisitions_status_check');
        DB::statement("ALTER TABLE purchase_requisitions ADD CONSTRAINT purchase_requisitions_status_check CHECK (status IN (
            'draft',
            'submitted',
            'pending_approval',
            'approved',
            'rfq_created',
            'po_created',
            'partially_ordered',
            'fully_ordered',
            'closed',
            'rejected',
            'cancelled',
            'transfer'
        ))");
    }

    public function down(): void
    {
        DB::table('purchase_requisitions')->where('status', 'transfer')->update(['status' => 'draft']);

        DB::statement('ALTER TABLE purchase_requisitions DROP CONSTRAINT IF EXISTS purchase_requisitions_status_check');
        DB::statement("ALTER TABLE purchase_requisitions ADD CONSTRAINT purchase_requisitions_status_check CHECK (status IN (
            'draft',
            'submitted',
            'pending_approval',
            'approved',
            'rfq_created',
            'po_created',
            'partially_ordered',
            'fully_ordered',
            'closed',
            'rejected',
            'cancelled'
        ))");
    }
};
