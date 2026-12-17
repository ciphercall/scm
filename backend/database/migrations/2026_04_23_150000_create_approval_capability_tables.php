<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('approval_capabilities', function (Blueprint $table) {
            $table->id();
            $table->string('key')->unique();
            $table->string('label');
            $table->text('description')->nullable();
            $table->string('parentPermission');
            $table->string('valueType')->default('string');
            $table->string('aggregationStrategy')->default('first');
            $table->string('scopeType')->nullable();
            $table->json('options')->nullable();
            $table->boolean('isActive')->default(true);
            $table->timestamps();
        });

        Schema::create('role_approval_capabilities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('roleId')->constrained('roles')->cascadeOnDelete();
            $table->foreignId('approvalCapabilityId')->constrained('approval_capabilities')->cascadeOnDelete();
            $table->foreignId('companyId')->nullable()->constrained('companies')->nullOnDelete();
            $table->string('value');
            $table->timestamps();

            $table->index(['roleId', 'approvalCapabilityId'], 'role_capability_role_capability_idx');
            $table->index(['approvalCapabilityId', 'companyId'], 'role_capability_scope_idx');
        });

        Schema::create('user_approval_capabilities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('userId')->constrained('users')->cascadeOnDelete();
            $table->foreignId('approvalCapabilityId')->constrained('approval_capabilities')->cascadeOnDelete();
            $table->foreignId('companyId')->nullable()->constrained('companies')->nullOnDelete();
            $table->string('value');
            $table->timestamps();

            $table->index(['userId', 'approvalCapabilityId'], 'user_capability_user_capability_idx');
            $table->index(['approvalCapabilityId', 'companyId'], 'user_capability_scope_idx');
        });

        $catalog = collect(config('approval_capabilities.catalog', []))
            ->filter(fn ($capability) => is_array($capability) && !empty($capability['key']))
            ->map(function (array $capability) {
                return [
                    'key' => trim((string) $capability['key']),
                    'label' => trim((string) ($capability['label'] ?? $capability['key'])),
                    'description' => $capability['description'] ?? null,
                    'parentPermission' => trim((string) ($capability['parent_permission'] ?? '')),
                    'valueType' => trim((string) ($capability['value_type'] ?? 'string')),
                    'aggregationStrategy' => trim((string) ($capability['aggregation_strategy'] ?? 'first')),
                    'scopeType' => $capability['scope_type'] ?? null,
                    'options' => !empty($capability['options']) ? json_encode($capability['options'], JSON_THROW_ON_ERROR) : null,
                    'isActive' => array_key_exists('is_active', $capability) ? (bool) $capability['is_active'] : true,
                    'created_at' => now(),
                    'updated_at' => now(),
                ];
            })
            ->values()
            ->all();

        if (!empty($catalog)) {
            DB::table('approval_capabilities')->insert($catalog);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('user_approval_capabilities');
        Schema::dropIfExists('role_approval_capabilities');
        Schema::dropIfExists('approval_capabilities');
    }
};