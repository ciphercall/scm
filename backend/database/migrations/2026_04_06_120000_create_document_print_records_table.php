<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('document_print_records', function (Blueprint $table) {
            $table->id();
            $table->string('documentType', 50);
            $table->string('documentLabel', 120);
            $table->unsignedBigInteger('documentId');
            $table->string('documentNumber')->nullable();
            $table->foreignId('companyId')->nullable()->constrained('companies')->nullOnDelete();
            $table->string('verificationCode')->unique();
            $table->string('barcodeValue')->unique();
            $table->string('barcodeFormat', 40)->default('code128');
            $table->foreignId('printedById')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('printedAt');
            $table->json('snapshot');
            $table->json('meta')->nullable();
            $table->timestamps();

            $table->index(['documentType', 'documentId']);
            $table->index('documentNumber');
            $table->index('printedAt');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('document_print_records');
    }
};