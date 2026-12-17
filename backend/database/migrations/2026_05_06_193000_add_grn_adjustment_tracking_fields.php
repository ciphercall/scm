<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('goods_receive_notes', function (Blueprint $table) {
            if (!Schema::hasColumn('goods_receive_notes', 'adjustedAt')) {
                $table->timestamp('adjustedAt')->nullable()->after('verifiedAt');
            }
            if (!Schema::hasColumn('goods_receive_notes', 'adjustedBy')) {
                $table->foreignId('adjustedBy')->nullable()->after('adjustedAt')->constrained('users');
            }
            if (!Schema::hasColumn('goods_receive_notes', 'stockPostedAt')) {
                $table->timestamp('stockPostedAt')->nullable()->after('adjustedBy');
            }
            if (!Schema::hasColumn('goods_receive_notes', 'stockPostedBy')) {
                $table->foreignId('stockPostedBy')->nullable()->after('stockPostedAt')->constrained('users');
            }
        });

        Schema::table('grn_items', function (Blueprint $table) {
            if (!Schema::hasColumn('grn_items', 'adjustedQty')) {
                $table->decimal('adjustedQty', 15, 4)->default(0)->after('pendingQcQty');
            }
            if (!Schema::hasColumn('grn_items', 'stockPostedQty')) {
                $table->decimal('stockPostedQty', 15, 4)->default(0)->after('adjustedQty');
            }
        });

        Schema::table('stock_ledgers', function (Blueprint $table) {
            if (!Schema::hasColumn('stock_ledgers', 'sourceKey')) {
                $table->string('sourceKey')->nullable()->after('referenceNo');
                $table->unique('sourceKey');
            }
        });
    }

    public function down(): void
    {
        Schema::table('stock_ledgers', function (Blueprint $table) {
            if (Schema::hasColumn('stock_ledgers', 'sourceKey')) {
                $table->dropUnique(['sourceKey']);
                $table->dropColumn('sourceKey');
            }
        });

        Schema::table('grn_items', function (Blueprint $table) {
            if (Schema::hasColumn('grn_items', 'stockPostedQty')) {
                $table->dropColumn('stockPostedQty');
            }
            if (Schema::hasColumn('grn_items', 'adjustedQty')) {
                $table->dropColumn('adjustedQty');
            }
        });

        Schema::table('goods_receive_notes', function (Blueprint $table) {
            if (Schema::hasColumn('goods_receive_notes', 'stockPostedBy')) {
                $table->dropConstrainedForeignId('stockPostedBy');
            }
            if (Schema::hasColumn('goods_receive_notes', 'stockPostedAt')) {
                $table->dropColumn('stockPostedAt');
            }
            if (Schema::hasColumn('goods_receive_notes', 'adjustedBy')) {
                $table->dropConstrainedForeignId('adjustedBy');
            }
            if (Schema::hasColumn('goods_receive_notes', 'adjustedAt')) {
                $table->dropColumn('adjustedAt');
            }
        });
    }
};
