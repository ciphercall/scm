<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {

    public function up(): void
    {
        DB::statement("
            ALTER TABLE product_requests 
            DROP CONSTRAINT IF EXISTS \"product_requests_requestType_check\"
        ");

        DB::statement("
            ALTER TABLE product_requests 
            ADD CONSTRAINT \"product_requests_requestType_check\" 
            CHECK (
                \"requestType\" IN (
                    'consumption',
                    'production',
                    'repair',
                    'capex',
                    'maintenance',
                    'project',
                    'other'
                )
            )
        ");
    }

    public function down(): void
    {
        DB::statement("
            ALTER TABLE product_requests 
            DROP CONSTRAINT IF EXISTS \"product_requests_requestType_check\"
        ");

        DB::statement("
            ALTER TABLE product_requests 
            ADD CONSTRAINT \"product_requests_requestType_check\" 
            CHECK (
                \"requestType\" IN (
                    'consumption',
                    'production',
                    'repair',
                    'capex',
                    'maintenance',
                    'other'
                )
            )
        ");
    }
};