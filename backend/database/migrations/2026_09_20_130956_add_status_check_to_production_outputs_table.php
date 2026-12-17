<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement("
            ALTER TABLE production_outputs
            ADD CONSTRAINT production_outputs_status_check
            CHECK (
                status IN (
                    'draft',
                    'posted',
                    'reversed',
                    'cancelled'
                )
            )
        ");
    }

    public function down(): void
    {
        DB::statement("
            ALTER TABLE production_outputs
            DROP CONSTRAINT IF EXISTS production_outputs_status_check
        ");
    }
};