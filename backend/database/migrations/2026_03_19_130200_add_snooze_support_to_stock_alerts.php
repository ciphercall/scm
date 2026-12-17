<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('stock_alerts', 'isSnoozed')) {
            Schema::table('stock_alerts', function (Blueprint $table) {
                $table->boolean('isSnoozed')->default(false);
            });
        }

        if (!Schema::hasColumn('stock_alerts', 'snoozedUntil')) {
            Schema::table('stock_alerts', function (Blueprint $table) {
                $table->timestamp('snoozedUntil')->nullable();
            });
        }

        if (!Schema::hasColumn('stock_alerts', 'snoozeReason')) {
            Schema::table('stock_alerts', function (Blueprint $table) {
                $table->text('snoozeReason')->nullable();
            });
        }

        if (!Schema::hasColumn('stock_alerts', 'lastSnoozedBy')) {
            Schema::table('stock_alerts', function (Blueprint $table) {
                $table->foreignId('lastSnoozedBy')->nullable()->constrained('users')->nullOnDelete();
            });
        }

        if (!Schema::hasTable('stock_alert_snoozes')) {
            Schema::create('stock_alert_snoozes', function (Blueprint $table) {
                $table->id();
                $table->foreignId('alertId')->constrained('stock_alerts')->cascadeOnDelete();
                $table->foreignId('productId')->constrained('products');
                $table->foreignId('sectorId')->nullable()->constrained('sectors')->nullOnDelete();
                $table->foreignId('companyId')->constrained('companies');
                $table->date('startDate');
                $table->date('reviewDate')->nullable();
                $table->date('endDate')->nullable();
                $table->enum('status', ['active', 'ended', 'cancelled'])->default('active');
                $table->text('reason');
                $table->foreignId('snoozedBy')->constrained('users');
                $table->foreignId('endedBy')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('endedAt')->nullable();
                $table->timestamps();

                $table->index(['companyId', 'status']);
            });
        } else {
            DB::statement('CREATE INDEX IF NOT EXISTS stock_alert_snoozes_companyid_status_index ON stock_alert_snoozes ("companyId", status)');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_alert_snoozes');

        Schema::table('stock_alerts', function (Blueprint $table) {
            $table->dropConstrainedForeignId('lastSnoozedBy');
            $table->dropColumn(['isSnoozed', 'snoozedUntil', 'snoozeReason']);
        });
    }
};