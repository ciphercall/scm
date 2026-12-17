<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('stock_receives', function (Blueprint $table) {

            $table->id();

            // Transfer Info
            $table->foreignId('transferId')
                ->constrained('stock_transfers');

            $table->foreignId('transferFrom')
                ->nullable()
                ->constrained('sectors');

            // Receive Info
            $table->foreignId('receiveHead')
                ->nullable()
                ->constrained('users');

            $table->unsignedBigInteger('receiveStore')
                ->nullable();
               

            // Invoice
            $table->string('invoiceNo')->nullable();
            $table->date('invoiceDate')->nullable();

            // Labour
            $table->unsignedBigInteger('unloadBy')->nullable();

            $table->unsignedBigInteger('labourId')->nullable();

            $table->double('labourBill', 15, 2)
                ->default(0);

            $table->boolean('isLabourBill')
                ->default(false);

            $table->foreignId('billingHead')
                ->nullable()
                ->constrained('account_ledger_name');

            // Others
            $table->text('remark')->nullable();

            // Approval & Status
            $table->foreignId('createdBy')
                ->constrained('users');

            $table->foreignId('approvedBy')
                ->nullable()
                ->constrained('users');

            $table->enum('status', [
                'draft',
                'pending',
                'approved',
                'received',
                'cancelled'
            ])->default('draft');

            $table->timestamps();
            $table->softDeletes();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('stock_receives');
    }
};