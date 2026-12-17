<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('vehicles', function (Blueprint $table) {
            if (!Schema::hasColumn('vehicles', 'externalTransportId')) {
                $table->unsignedBigInteger('externalTransportId')->nullable()->after('companyId');
                $table->unique(['companyId', 'externalTransportId'], 'vehicles_company_external_transport_unique');
                $table->index('externalTransportId');
            }
        });
    }

    public function down(): void
    {
        Schema::table('vehicles', function (Blueprint $table) {
            if (Schema::hasColumn('vehicles', 'externalTransportId')) {
                $table->dropUnique('vehicles_company_external_transport_unique');
                $table->dropIndex(['externalTransportId']);
                $table->dropColumn('externalTransportId');
            }
        });
    }
};
