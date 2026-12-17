<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('product_requests', function (Blueprint $table) {
            // Plain bigint, no FK — value is sourced from the external
            // Transport service's vehicle API, not a local table.
            $table->unsignedBigInteger('vehicleId')
                  ->nullable()
                  ->after('requestType');
            $table->index('vehicleId');
        });

        // PostgreSQL enum modification
        DB::statement("
            ALTER TABLE product_requests
            DROP CONSTRAINT IF EXISTS product_requests_requesttype_check
        ");

        DB::statement("
            ALTER TABLE product_requests
            ADD CONSTRAINT product_requests_requesttype_check
            CHECK (\"requestType\" IN (
                'consumption',
                'production',
                'repair',
                'capex',
                'maintenance',
                'project',
                'vehicle_maintenance',
                'transport',
                'other'
            ))
        ");
    }

    public function down(): void
    {
        Schema::table('product_requests', function (Blueprint $table) {
            $table->dropIndex(['vehicleId']);
            $table->dropColumn('vehicleId');
        });

        DB::statement("
            ALTER TABLE product_requests
            DROP CONSTRAINT IF EXISTS product_requests_requesttype_check
        ");

        DB::statement("
            ALTER TABLE product_requests
            ADD CONSTRAINT product_requests_requesttype_check
            CHECK (\"requestType\" IN (
                'consumption',
                'production',
                'repair',
                'capex',
                'maintenance',
                'other'
            ))
        ");
    }
};